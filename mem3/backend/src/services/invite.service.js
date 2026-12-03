import { InviteModel } from '../models/Invite.js';
import { TeamModel } from '../models/Team.js';
import { MembershipModel } from '../models/Membership.js';
import { JoinRequestModel } from '../models/JoinRequest.js';
import { UserModel } from '../models/external/User.stub.js';
import {
  INVITE_EXPIRY_MS,
  INVITE_STATUS,
  JOIN_REQUEST_STATUS,
  MEMBERSHIP_ROLE,
  MEMBERSHIP_STATUS,
  TEAM_MODERATION_STATUS,
} from '../constants/statuses.js';
import { SOCKET_EVENTS, SOCKET_ROOMS } from '../constants/socketEvents.js';
import { emitSocketEvent } from '../socket/socketManager.js';
import { runInTransaction } from '../utils/transaction.js';
import { ApiError } from '../utils/ApiError.js';
import { assertTeamMutable } from './lock.service.js';

/**
 * Persists expired status for any pending invites whose 48h window has elapsed.
 */
export async function syncExpiredInvites(filter = {}, session = null) {
  await InviteModel.updateMany(
    {
      ...filter,
      status: INVITE_STATUS.PENDING,
      expiresAt: { $lte: new Date() },
    },
    {
      $set: {
        status: INVITE_STATUS.EXPIRED,
        respondedAt: new Date(),
      },
    },
    { session }
  );
}

export async function sendInvite({ teamId, captainId, inviteeId, inviteeEmail, message }) {
  const result = await runInTransaction(async (session) => {
    const { team } = await assertTeamMutable(teamId, session);

    if (String(team.captainId) !== String(captainId)) {
      throw new ApiError(403, 'Only the team captain can send invitations.');
    }

    if (team.currentSize >= team.maxSize) {
      throw new ApiError(409, 'Team is already at maximum capacity.');
    }

    let targetUser = null;
    if (inviteeId) {
      targetUser = await UserModel.findById(inviteeId).session(session);
    } else if (inviteeEmail) {
      targetUser = await UserModel.findOne({
        email: String(inviteeEmail).toLowerCase().trim(),
      }).session(session);
    }

    if (!targetUser) {
      throw new ApiError(404, 'Invited user not found.');
    }

    if (String(targetUser._id) === String(captainId)) {
      throw new ApiError(400, 'You cannot invite yourself.');
    }

    const existingMembership = await MembershipModel.findOne({
      eventId: team.eventId,
      userId: targetUser._id,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (existingMembership) {
      throw new ApiError(409, 'This user already belongs to a team in this event.');
    }

    await syncExpiredInvites({ teamId, inviteeId: targetUser._id }, session);

    const [invite] = await InviteModel.create(
      [
        {
          teamId,
          eventId: team.eventId,
          invitedBy: captainId,
          inviteeId: targetUser._id,
          message,
          expiresAt: new Date(Date.now() + INVITE_EXPIRY_MS),
        },
      ],
      { session }
    );

    return { invite, team, targetUser };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_INVITE_RECEIVED,
    { invite: result.invite, teamName: result.team.name },
    [SOCKET_ROOMS.user(result.targetUser._id)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      type: 'invite_received',
      teamId: result.team._id,
      message: `You received a team invitation from "${result.team.name}".`,
    },
    [SOCKET_ROOMS.user(result.targetUser._id)]
  );

  return result.invite;
}

export async function getIncomingInvites(userId) {
  await syncExpiredInvites({ inviteeId: userId });

  return InviteModel.find({ inviteeId: userId })
    .populate('teamId', 'name description currentSize maxSize isLocked requiredSkills')
    .populate('eventId', 'title teamLockDeadline')
    .populate('invitedBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getTeamInvites(teamId, captainId) {
  const team = await TeamModel.findById(teamId).lean();
  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }
  if (String(team.captainId) !== String(captainId)) {
    throw new ApiError(403, 'Only the team captain can view team invitations.');
  }

  await syncExpiredInvites({ teamId });

  return InviteModel.find({ teamId })
    .populate('inviteeId', 'name email skills')
    .sort({ createdAt: -1 })
    .lean();
}

export async function acceptInvite(inviteId, userId) {
  const inviteCheck = await InviteModel.findById(inviteId);
  if (!inviteCheck) {
    throw new ApiError(404, 'Invitation not found.');
  }
  if (String(inviteCheck.inviteeId) !== String(userId)) {
    throw new ApiError(403, 'You can only accept invitations addressed to you.');
  }

  // Enforce 48h expiry before transaction and persist expired status
  if (inviteCheck.status === INVITE_STATUS.PENDING && inviteCheck.expiresAt <= new Date()) {
    inviteCheck.status = INVITE_STATUS.EXPIRED;
    inviteCheck.respondedAt = new Date();
    await inviteCheck.save();
    throw new ApiError(410, 'Invitation has expired (48-hour window elapsed).');
  }

  const result = await runInTransaction(async (session) => {
    const now = new Date();
    // Atomically claim the pending, unexpired invite to prevent concurrent double-accept
    const invite = await InviteModel.findOneAndUpdate(
      {
        _id: inviteId,
        inviteeId: userId,
        status: INVITE_STATUS.PENDING,
        expiresAt: { $gt: now },
      },
      {
        $set: { status: INVITE_STATUS.ACCEPTED, respondedAt: now },
      },
      { session, new: true }
    );

    if (!invite) {
      throw new ApiError(409, 'Invitation is no longer pending or has expired.');
    }

    await assertTeamMutable(invite.teamId, session);

    // Enforce one team per user per event
    const existingMembership = await MembershipModel.findOne({
      eventId: invite.eventId,
      userId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (existingMembership) {
      throw new ApiError(409, 'You already belong to a team in this event.');
    }

    // Atomic seat allocation: only succeeds if currentSize < maxSize and team is unlocked & active
    const updatedTeam = await TeamModel.findOneAndUpdate(
      {
        _id: invite.teamId,
        isLocked: false,
        moderationStatus: TEAM_MODERATION_STATUS.ACTIVE,
        $expr: { $lt: ['$currentSize', '$maxSize'] },
      },
      { $inc: { currentSize: 1 } },
      { session, new: true }
    );

    if (!updatedTeam) {
      throw new ApiError(409, 'Team has no open seats remaining or is locked.');
    }

    const [membership] = await MembershipModel.create(
      [
        {
          teamId: updatedTeam._id,
          eventId: updatedTeam.eventId,
          userId,
          role: MEMBERSHIP_ROLE.MEMBER,
          status: MEMBERSHIP_STATUS.ACTIVE,
        },
      ],
      { session }
    );

    // Supersede other pending invites/requests for this user in this event
    await InviteModel.updateMany(
      {
        _id: { $ne: invite._id },
        eventId: updatedTeam.eventId,
        inviteeId: userId,
        status: INVITE_STATUS.PENDING,
      },
      { $set: { status: INVITE_STATUS.DECLINED, respondedAt: now } },
      { session }
    );
    await JoinRequestModel.updateMany(
      {
        eventId: updatedTeam.eventId,
        applicantId: userId,
        status: JOIN_REQUEST_STATUS.PENDING,
      },
      { $set: { status: JOIN_REQUEST_STATUS.WITHDRAWN } },
      { session }
    );

    return { invite, team: updatedTeam, membership };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_INVITE_ACCEPTED,
    { inviteId: result.invite._id, teamId: result.team._id, userId },
    [SOCKET_ROOMS.team(result.team._id), SOCKET_ROOMS.user(result.team.captainId)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.TEAM_MEMBER_JOINED,
    { teamId: result.team._id, userId, currentSize: result.team.currentSize },
    [SOCKET_ROOMS.team(result.team._id), SOCKET_ROOMS.event(result.team.eventId)]
  );

  return result;
}

export async function declineInvite(inviteId, userId) {
  const invite = await InviteModel.findById(inviteId);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }
  if (String(invite.inviteeId) !== String(userId)) {
    throw new ApiError(403, 'You can only decline invitations addressed to you.');
  }
  if (invite.status !== INVITE_STATUS.PENDING) {
    throw new ApiError(409, `Invitation is already ${invite.status}.`);
  }

  if (invite.expiresAt <= new Date()) {
    invite.status = INVITE_STATUS.EXPIRED;
    invite.respondedAt = new Date();
    await invite.save();
    throw new ApiError(410, 'Invitation has already expired.');
  }

  invite.status = INVITE_STATUS.DECLINED;
  invite.respondedAt = new Date();
  await invite.save();

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_INVITE_DECLINED,
    { inviteId: invite._id, teamId: invite.teamId, userId },
    [SOCKET_ROOMS.user(invite.invitedBy)]
  );

  return invite;
}

export async function cancelInvite(inviteId, captainId) {
  const invite = await InviteModel.findById(inviteId);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }
  if (String(invite.invitedBy) !== String(captainId)) {
    throw new ApiError(403, 'Only the team captain who sent the invite can cancel it.');
  }
  if (invite.status !== INVITE_STATUS.PENDING) {
    throw new ApiError(409, `Cannot cancel an invite with status "${invite.status}".`);
  }

  invite.status = INVITE_STATUS.CANCELLED;
  invite.respondedAt = new Date();
  await invite.save();

  return invite;
}
