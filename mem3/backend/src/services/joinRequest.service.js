import { JoinRequestModel } from '../models/JoinRequest.js';
import { TeamModel } from '../models/Team.js';
import { MembershipModel } from '../models/Membership.js';
import { InviteModel } from '../models/Invite.js';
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
import { assertTeamMutable } from './lock.service.js';

export async function createJoinRequest({ teamId, applicantId, message, proposedRole }) {
  const result = await runInTransaction(async (session) => {
    const { team } = await assertTeamMutable(teamId, session);

    if (!team.isRecruiting) {
      throw new ApiError(400, 'This team is not currently recruiting.');
    }
    if (team.currentSize >= team.maxSize) {
      throw new ApiError(409, 'This team has no open seats.');
    }

    const existingMembership = await MembershipModel.findOne({
      eventId: team.eventId,
      userId: applicantId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (existingMembership) {
      throw new ApiError(409, 'You already belong to a team in this event.');
    }

    const [request] = await JoinRequestModel.create(
      [
        {
          teamId,
          eventId: team.eventId,
          applicantId,
          message,
          proposedRole,
        },
      ],
      { session }
    );

    return { request, team };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_JOIN_REQUEST_RECEIVED,
    { request: result.request, teamId: result.team._id },
    [SOCKET_ROOMS.user(result.team.captainId), SOCKET_ROOMS.team(result.team._id)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      type: 'join_request_received',
      teamId: result.team._id,
      message: `New join request for "${result.team.name}".`,
    },
    [SOCKET_ROOMS.user(result.team.captainId)]
  );

  return result.request;
}

export async function getMyJoinRequests(applicantId) {
  return JoinRequestModel.find({ applicantId })
    .populate('teamId', 'name description currentSize maxSize isRecruiting isLocked')
    .populate('eventId', 'title teamLockDeadline')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getTeamJoinRequests(teamId, captainId) {
  const team = await TeamModel.findById(teamId).lean();
  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }
  if (String(team.captainId) !== String(captainId)) {
    throw new ApiError(403, 'Only the team captain can view join requests.');
  }

  return JoinRequestModel.find({ teamId })
    .populate('applicantId', 'name email skills avatarUrl')
    .sort({ createdAt: -1 })
    .lean();
}

export async function approveJoinRequest(requestId, captainId) {
  const result = await runInTransaction(async (session) => {
    const request = await JoinRequestModel.findOneAndUpdate(
      { _id: requestId, status: JOIN_REQUEST_STATUS.PENDING },
      {
        $set: {
          status: JOIN_REQUEST_STATUS.APPROVED,
          reviewedBy: captainId,
          reviewedAt: new Date(),
        },
      },
      { session, new: true }
    );

    if (!request) {
      throw new ApiError(409, 'Join request not found or is no longer pending.');
    }

    const { team } = await assertTeamMutable(request.teamId, session);

    if (String(team.captainId) !== String(captainId)) {
      throw new ApiError(403, 'Only the team captain can approve join requests.');
    }

    const existingMembership = await MembershipModel.findOne({
      eventId: team.eventId,
      userId: request.applicantId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (existingMembership) {
      throw new ApiError(409, 'Applicant already belongs to a team in this event.');
    }

    // Atomic seat allocation
    const updatedTeam = await TeamModel.findOneAndUpdate(
      {
        _id: team._id,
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
          userId: request.applicantId,
          role: MEMBERSHIP_ROLE.MEMBER,
          status: MEMBERSHIP_STATUS.ACTIVE,
        },
      ],
      { session }
    );

    // Supersede other pending requests/invites for this user in this event
    await JoinRequestModel.updateMany(
      {
        _id: { $ne: request._id },
        eventId: updatedTeam.eventId,
        applicantId: request.applicantId,
        status: JOIN_REQUEST_STATUS.PENDING,
      },
      { $set: { status: JOIN_REQUEST_STATUS.WITHDRAWN } },
      { session }
    );
    await InviteModel.updateMany(
      {
        eventId: updatedTeam.eventId,
        inviteeId: request.applicantId,
        status: INVITE_STATUS.PENDING,
      },
      { $set: { status: INVITE_STATUS.DECLINED, respondedAt: new Date() } },
      { session }
    );

    return { request, team: updatedTeam, membership };
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_JOIN_REQUEST_UPDATED,
    { requestId: result.request._id, status: JOIN_REQUEST_STATUS.APPROVED, teamId: result.team._id },
    [SOCKET_ROOMS.user(result.request.applicantId), SOCKET_ROOMS.team(result.team._id)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.TEAM_MEMBER_JOINED,
    { teamId: result.team._id, userId: result.request.applicantId, currentSize: result.team.currentSize },
    [SOCKET_ROOMS.team(result.team._id), SOCKET_ROOMS.event(result.team.eventId)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      type: 'join_request_approved',
      teamId: result.team._id,
      message: `Your request to join "${result.team.name}" was approved!`,
    },
    [SOCKET_ROOMS.user(result.request.applicantId)]
  );

  return result;
}

export async function rejectJoinRequest(requestId, captainId) {
  const request = await JoinRequestModel.findById(requestId);
  if (!request) {
    throw new ApiError(404, 'Join request not found.');
  }

  const team = await TeamModel.findById(request.teamId);
  if (!team || String(team.captainId) !== String(captainId)) {
    throw new ApiError(403, 'Only the team captain can reject join requests.');
  }

  if (request.status !== JOIN_REQUEST_STATUS.PENDING) {
    throw new ApiError(409, `Join request is already ${request.status}.`);
  }

  request.status = JOIN_REQUEST_STATUS.REJECTED;
  request.reviewedBy = captainId;
  request.reviewedAt = new Date();
  await request.save();

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_JOIN_REQUEST_UPDATED,
    { requestId: request._id, status: JOIN_REQUEST_STATUS.REJECTED, teamId: team._id },
    [SOCKET_ROOMS.user(request.applicantId)]
  );

  return request;
}

export async function withdrawJoinRequest(requestId, applicantId) {
  const request = await JoinRequestModel.findById(requestId);
  if (!request) {
    throw new ApiError(404, 'Join request not found.');
  }
  if (String(request.applicantId) !== String(applicantId)) {
    throw new ApiError(403, 'You can only withdraw your own join requests.');
  }
  if (request.status !== JOIN_REQUEST_STATUS.PENDING) {
    throw new ApiError(409, `Cannot withdraw a request with status "${request.status}".`);
  }

  request.status = JOIN_REQUEST_STATUS.WITHDRAWN;
  await request.save();
  return request;
}
