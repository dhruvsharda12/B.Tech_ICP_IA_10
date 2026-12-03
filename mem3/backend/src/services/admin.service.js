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

export async function getPlatformAnalytics() {
  const [teams, activeMemberships, pendingInvites, pendingRequests] = await Promise.all([
    TeamModel.find({}).populate('eventId', 'title').lean(),
    MembershipModel.countDocuments({ status: MEMBERSHIP_STATUS.ACTIVE }),
    InviteModel.countDocuments({ status: INVITE_STATUS.PENDING }),
    JoinRequestModel.countDocuments({ status: JOIN_REQUEST_STATUS.PENDING }),
  ]);

  const totalTeams = teams.length;
  const moderationBreakdown = {
    active: teams.filter((t) => t.moderationStatus === TEAM_MODERATION_STATUS.ACTIVE).length,
    flagged: teams.filter((t) => t.moderationStatus === TEAM_MODERATION_STATUS.FLAGGED).length,
    disbanded: teams.filter((t) => t.moderationStatus === TEAM_MODERATION_STATUS.DISBANDED).length,
  };

  // Teams per event
  const eventMap = new Map();
  for (const t of teams) {
    const title = t.eventId?.title || 'Unknown Event';
    eventMap.set(title, (eventMap.get(title) || 0) + 1);
  }
  const teamsByEvent = Array.from(eventMap.entries()).map(([event, count]) => ({
    event,
    teams: count,
  }));

  // Formation trend
  const trendMap = new Map();
  for (const t of teams) {
    const day = new Date(t.createdAt).toISOString().slice(0, 10);
    trendMap.set(day, (trendMap.get(day) || 0) + 1);
  }
  const formationTrend = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, teams: count }));

  return {
    summary: {
      totalTeams,
      activeMemberships,
      pendingInvites,
      pendingRequests,
      lockedTeams: teams.filter((t) => t.isLocked).length,
      flaggedTeams: moderationBreakdown.flagged,
    },
    moderationBreakdown,
    teamsByEvent,
    formationTrend,
  };
}

export async function listAllTeams(filters = {}) {
  const query = {};
  if (filters.eventId) query.eventId = filters.eventId;
  if (filters.moderationStatus) query.moderationStatus = filters.moderationStatus;
  if (filters.approvalStatus) query.approvalStatus = filters.approvalStatus;
  if (filters.isLocked === 'true' || filters.isLocked === 'false') {
    query.isLocked = filters.isLocked === 'true';
  }
  if (filters.search) {
    query.name = { $regex: filters.search, $options: 'i' };
  }

  return TeamModel.find(query)
    .populate('captainId', 'name email')
    .populate('eventId', 'title teamLockDeadline')
    .sort({ createdAt: -1 })
    .lean();
}

export async function forceLockTeam(teamId, { isLocked, lockReason }) {
  const team = await TeamModel.findByIdAndUpdate(
    teamId,
    isLocked
      ? {
          $set: {
            isLocked: true,
            lockedAt: new Date(),
            lockReason: lockReason || 'Locked by administrator',
          },
        }
      : {
          $set: {
            isLocked: false,
            lockedAt: null,
            lockReason: null,
          },
        },
    { new: true }
  );

  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_LOCKED,
    { teamId: team._id, eventId: team.eventId, isLocked, lockReason },
    [SOCKET_ROOMS.team(team._id), SOCKET_ROOMS.event(team.eventId)]
  );

  return team;
}

export async function moderateTeam(teamId, { moderationStatus, moderationReason }) {
  const updatedTeam = await runInTransaction(async (session) => {
    const team = await TeamModel.findById(teamId).session(session);
    if (!team) {
      throw new ApiError(404, 'Team not found.');
    }

    team.moderationStatus = moderationStatus;
    team.moderationReason = moderationReason || '';

    if (moderationStatus === TEAM_MODERATION_STATUS.DISBANDED) {
      team.currentSize = 0;
      team.isRecruiting = false;

      await MembershipModel.updateMany(
        { teamId, status: MEMBERSHIP_STATUS.ACTIVE },
        { $set: { status: MEMBERSHIP_STATUS.REMOVED, leftAt: new Date() } },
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
    }

    await team.save({ session });
    return team;
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_UPDATED,
    { teamId: updatedTeam._id, eventId: updatedTeam.eventId, action: 'moderated', team: updatedTeam },
    [SOCKET_ROOMS.team(updatedTeam._id), SOCKET_ROOMS.event(updatedTeam.eventId)]
  );

  return updatedTeam;
}

export async function removeMemberFromTeam(teamId, userId) {
  const result = await runInTransaction(async (session) => {
    const team = await TeamModel.findById(teamId).session(session);
    if (!team) {
      throw new ApiError(404, 'Team not found.');
    }

    const membership = await MembershipModel.findOne({
      teamId,
      userId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    }).session(session);

    if (!membership) {
      throw new ApiError(404, 'Active membership not found for this user in this team.');
    }

    membership.status = MEMBERSHIP_STATUS.REMOVED;
    membership.leftAt = new Date();
    await membership.save({ session });

    const newSize = Math.max(0, team.currentSize - 1);
    team.currentSize = newSize;

    // If removed user was captain, promote next oldest active member or disband if empty
    if (String(team.captainId) === String(userId)) {
      const nextMember = await MembershipModel.findOne({
        teamId,
        status: MEMBERSHIP_STATUS.ACTIVE,
      })
        .sort({ joinedAt: 1 })
        .session(session);

      if (nextMember) {
        nextMember.role = MEMBERSHIP_ROLE.CAPTAIN;
        await nextMember.save({ session });
        team.captainId = nextMember.userId;
      } else {
        team.moderationStatus = TEAM_MODERATION_STATUS.DISBANDED;
        team.moderationReason = 'Disbanded after last member removed by admin';
      }
    }

    await team.save({ session });
    return team;
  });

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_MEMBER_LEFT,
    { teamId: result._id, userId, removedByAdmin: true },
    [SOCKET_ROOMS.team(result._id), SOCKET_ROOMS.user(userId)]
  );

  return result;
}
