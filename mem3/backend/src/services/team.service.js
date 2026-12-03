import { TeamModel } from '../models/Team.js';
import { MembershipModel } from '../models/Membership.js';
import { InviteModel } from '../models/Invite.js';
import { JoinRequestModel } from '../models/JoinRequest.js';
import {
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
import { assertEventUnlocked, assertTeamMutable } from './lock.service.js';

export async function createTeam({ userId, eventId, name, description, maxSize, isRecruiting, requiredSkills, lookingForRoles }) {
  const result = await runInTransaction(async (session) => {
    const event = await assertEventUnlocked(eventId, session);

    const existingMembership = await MembershipModel.findOne({
      eventId,
      userId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (existingMembership) {
      throw new ApiError(409, 'You already belong to a team in this event.');
    }

    const resolvedMaxSize = maxSize ?? event.maxTeamSize ?? 4;
    if (resolvedMaxSize > event.maxTeamSize) {
      throw new ApiError(
        400,
        `Team maxSize (${resolvedMaxSize}) cannot exceed event maximum (${event.maxTeamSize}).`
      );
    }

    const [team] = await TeamModel.create(
      [
        {
          eventId,
          name,
          description,
          captainId: userId,
          maxSize: resolvedMaxSize,
          currentSize: 1,
          isRecruiting,
          requiredSkills,
          lookingForRoles,
        },
      ],
      { session }
    );

    const [membership] = await MembershipModel.create(
      [
        {
          teamId: team._id,
          eventId,
          userId,
          role: MEMBERSHIP_ROLE.CAPTAIN,
          status: MEMBERSHIP_STATUS.ACTIVE,
        },
      ],
      { session }
    );

    // Supersede any pending invites/joinRequests for this user in this event
    await InviteModel.updateMany(
      { eventId, inviteeId: userId, status: INVITE_STATUS.PENDING },
      { $set: { status: INVITE_STATUS.DECLINED, respondedAt: new Date() } },
      { session }
    );
    await JoinRequestModel.updateMany(
      { eventId, applicantId: userId, status: JOIN_REQUEST_STATUS.PENDING },
      { $set: { status: JOIN_REQUEST_STATUS.WITHDRAWN } },
      { session }
    );

    return { team, membership };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_UPDATED,
    { teamId: result.team._id, eventId: result.team.eventId, action: 'created', team: result.team },
    [SOCKET_ROOMS.event(result.team.eventId)]
  );

  return result.team;
}

export async function listTeams(filters = {}) {
  const query = { moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED } };

  if (filters.eventId) query.eventId = filters.eventId;
  if (filters.isRecruiting === 'true' || filters.isRecruiting === true) {
    query.isRecruiting = true;
    query.isLocked = false;
  }
  if (filters.approvalStatus) query.approvalStatus = filters.approvalStatus;
  if (filters.skill) {
    query.requiredSkills = { $in: [new RegExp(filters.skill, 'i')] };
  }
  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { description: { $regex: filters.search, $options: 'i' } },
    ];
  }
  if (filters.hasOpenSeats === 'true' || filters.hasOpenSeats === true) {
    query.$expr = { $lt: ['$currentSize', '$maxSize'] };
  }

  return TeamModel.find(query)
    .populate('captainId', 'name email skills avatarUrl')
    .populate('eventId', 'title minTeamSize maxTeamSize teamLockDeadline')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getMyTeams(userId) {
  const memberships = await MembershipModel.find({
    userId,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
    .populate({
      path: 'teamId',
      populate: [
        { path: 'captainId', select: 'name email skills' },
        { path: 'eventId', select: 'title minTeamSize maxTeamSize teamLockDeadline' },
      ],
    })
    .sort({ joinedAt: -1 })
    .lean();

  const teamIds = memberships.map((m) => m.teamId?._id).filter(Boolean);
  const allMembers = await MembershipModel.find({
    teamId: { $in: teamIds },
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
    .populate('userId', 'name email skills avatarUrl')
    .lean();

  return memberships
    .filter((m) => m.teamId && m.teamId.moderationStatus !== TEAM_MODERATION_STATUS.DISBANDED)
    .map((m) => ({
      membershipRole: m.role,
      joinedAt: m.joinedAt,
      team: m.teamId,
      members: allMembers.filter((mem) => String(mem.teamId) === String(m.teamId._id)),
    }));
}

export async function getTeamById(teamId) {
  const team = await TeamModel.findById(teamId)
    .populate('captainId', 'name email skills avatarUrl')
    .populate('eventId', 'title minTeamSize maxTeamSize teamLockDeadline')
    .lean();

  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  const members = await MembershipModel.find({
    teamId,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
    .populate('userId', 'name email skills avatarUrl')
    .sort({ role: 1, joinedAt: 1 })
    .lean();

  return { team, members };
}

export async function updateTeam(teamId, actorId, updates) {
  const updatedTeam = await runInTransaction(async (session) => {
    const { team, event } = await assertTeamMutable(teamId, session);

    if (String(team.captainId) !== String(actorId)) {
      throw new ApiError(403, 'Only the team captain can update team settings.');
    }

    if (updates.maxSize !== undefined) {
      if (updates.maxSize < team.currentSize) {
        throw new ApiError(
          400,
          `maxSize (${updates.maxSize}) cannot be less than current team size (${team.currentSize}).`
        );
      }
      if (updates.maxSize > event.maxTeamSize) {
        throw new ApiError(
          400,
          `maxSize (${updates.maxSize}) cannot exceed event maximum (${event.maxTeamSize}).`
        );
      }
    }

    Object.assign(team, updates);
    await team.save({ session });
    return team;
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_UPDATED,
    { teamId: updatedTeam._id, eventId: updatedTeam.eventId, action: 'updated', team: updatedTeam },
    [SOCKET_ROOMS.team(updatedTeam._id), SOCKET_ROOMS.event(updatedTeam.eventId)]
  );

  return updatedTeam;
}

export async function transferCaptain(teamId, currentCaptainId, newCaptainId) {
  if (String(currentCaptainId) === String(newCaptainId)) {
    throw new ApiError(400, 'You are already the captain of this team.');
  }

  const updatedTeam = await runInTransaction(async (session) => {
    const { team } = await assertTeamMutable(teamId, session);

    if (String(team.captainId) !== String(currentCaptainId)) {
      throw new ApiError(403, 'Only the current captain can transfer captaincy.');
    }

    const oldCaptainMembership = await MembershipModel.findOne({
      teamId,
      userId: currentCaptainId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    const newCaptainMembership = await MembershipModel.findOne({
      teamId,
      userId: newCaptainId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (!oldCaptainMembership || !newCaptainMembership) {
      throw new ApiError(400, 'Target user must be an active member of this team.');
    }

    oldCaptainMembership.role = MEMBERSHIP_ROLE.MEMBER;
    newCaptainMembership.role = MEMBERSHIP_ROLE.CAPTAIN;
    team.captainId = newCaptainId;

    await oldCaptainMembership.save({ session });
    await newCaptainMembership.save({ session });
    await team.save({ session });

    return team;
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_CAPTAIN_TRANSFERRED,
    { teamId: updatedTeam._id, newCaptainId, previousCaptainId: currentCaptainId },
    [SOCKET_ROOMS.team(updatedTeam._id)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      type: 'captain_transferred',
      teamId: updatedTeam._id,
      message: `You have been promoted to captain of "${updatedTeam.name}".`,
    },
    [SOCKET_ROOMS.user(newCaptainId)]
  );

  return updatedTeam;
}

export async function leaveTeam(teamId, userId) {
  const result = await runInTransaction(async (session) => {
    const { team } = await assertTeamMutable(teamId, session);

    const membership = await MembershipModel.findOne({
      teamId,
      userId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (!membership) {
      throw new ApiError(404, 'You are not an active member of this team.');
    }

    const isCaptain = String(team.captainId) === String(userId);
    if (isCaptain && team.currentSize > 1) {
      throw new ApiError(
        400,
        'Captain must transfer captaincy to another member before leaving the team.'
      );
    }

    membership.status = MEMBERSHIP_STATUS.LEFT;
    membership.leftAt = new Date();
    await membership.save({ session });

    if (isCaptain && team.currentSize <= 1) {
      team.moderationStatus = TEAM_MODERATION_STATUS.DISBANDED;
      team.currentSize = 0;
      await team.save({ session });

      await InviteModel.updateMany(
        { teamId, status: INVITE_STATUS.PENDING },
        { $set: { status: INVITE_STATUS.CANCELLED, respondedAt: new Date() } },
        { session }
      );
      await JoinRequestModel.updateMany(
        { teamId, status: JOIN_REQUEST_STATUS.PENDING },
        { $set: { status: JOIN_REQUEST_STATUS.REJECTED, reviewedAt: new Date() } },
        { session }
      );
      return { team, disbanded: true };
    }

    const updatedTeam = await TeamModel.findByIdAndUpdate(
      teamId,
      { $inc: { currentSize: -1 } },
      { session, new: true }
    );

    return { team: updatedTeam, disbanded: false };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_MEMBER_LEFT,
    { teamId: result.team._id, userId, disbanded: result.disbanded },
    [SOCKET_ROOMS.team(result.team._id), SOCKET_ROOMS.event(result.team.eventId)]
  );

  return result;
}

export async function disbandTeam(teamId, actor) {
  const isAdmin = actor.role === 'admin';

  const team = await runInTransaction(async (session) => {
    const { team: targetTeam } = await assertTeamMutable(teamId, session, {
      allowAdminOverride: isAdmin,
    });

    if (!isAdmin && String(targetTeam.captainId) !== String(actor.id)) {
      throw new ApiError(403, 'Only the team captain or an admin can disband this team.');
    }

    targetTeam.moderationStatus = TEAM_MODERATION_STATUS.DISBANDED;
    targetTeam.currentSize = 0;
    if (isAdmin) {
      targetTeam.moderationReason = 'Disbanded by administrator';
    }
    await targetTeam.save({ session });

    await MembershipModel.updateMany(
      { teamId, status: MEMBERSHIP_STATUS.ACTIVE },
      { $set: { status: MEMBERSHIP_STATUS.LEFT, leftAt: new Date() } },
      { session }
    );
    await InviteModel.updateMany(
      { teamId, status: INVITE_STATUS.PENDING },
      { $set: { status: INVITE_STATUS.CANCELLED, respondedAt: new Date() } },
      { session }
    );
    await JoinRequestModel.updateMany(
      { teamId, status: JOIN_REQUEST_STATUS.PENDING },
      { $set: { status: JOIN_REQUEST_STATUS.REJECTED, reviewedAt: new Date() } },
      { session }
    );

    return targetTeam;
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_UPDATED,
    { teamId: team._id, eventId: team.eventId, action: 'disbanded', team },
    [SOCKET_ROOMS.team(team._id), SOCKET_ROOMS.event(team.eventId)]
  );

  return team;
}
