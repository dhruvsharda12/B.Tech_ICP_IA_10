import mongoose from 'mongoose';
import { TeamModel } from '../models/Team.js';
import { MembershipModel } from '../models/Membership.js';
import { InviteModel } from '../models/Invite.js';
import { JoinRequestModel } from '../models/JoinRequest.js';
import { EventModel } from '../models/external/Event.stub.js';
import {
  MEMBERSHIP_STATUS,
  TEAM_APPROVAL_STATUS,
  TEAM_MODERATION_STATUS,
} from '../constants/statuses.js';
import { SOCKET_EVENTS, SOCKET_ROOMS } from '../constants/socketEvents.js';
import { emitSocketEvent } from '../socket/socketManager.js';
import { ApiError } from '../utils/ApiError.js';
import { toCsv } from '../utils/csvExporter.js';

async function assertOrganiserAccess(eventId, actor) {
  const event = await EventModel.findById(eventId).lean();
  if (!event) {
    throw new ApiError(404, 'Event not found.');
  }
  if (actor.role !== 'admin' && String(event.organiserId) !== String(actor.id)) {
    throw new ApiError(403, 'You are not the organiser of this event.');
  }
  return event;
}

export async function listOrganiserEvents(actor) {
  const query = actor.role === 'admin' ? {} : { organiserId: actor.id };
  return EventModel.find(query).sort({ teamLockDeadline: 1 }).lean();
}

export async function listPublicEvents() {
  return EventModel.find({}).sort({ teamLockDeadline: 1 }).lean();
}

export async function getEventStats(eventId, actor) {
  const event = await assertOrganiserAccess(eventId, actor);
  const eventObjId = new mongoose.Types.ObjectId(eventId);

  const [teams, inviteCounts, joinRequestCounts] = await Promise.all([
    TeamModel.find({
      eventId: eventObjId,
      moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED },
    }).lean(),
    InviteModel.aggregate([
      { $match: { eventId: eventObjId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    JoinRequestModel.aggregate([
      { $match: { eventId: eventObjId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const totalTeams = teams.length;
  const totalMembers = teams.reduce((sum, t) => sum + (t.currentSize || 0), 0);
  const totalCapacity = teams.reduce((sum, t) => sum + (t.maxSize || 0), 0);
  const fullTeams = teams.filter((t) => t.currentSize >= t.maxSize).length;
  const recruitingTeams = teams.filter((t) => t.isRecruiting && !t.isLocked && t.currentSize < t.maxSize).length;
  const lockedTeams = teams.filter((t) => t.isLocked).length;

  const approvalBreakdown = {
    pending: teams.filter((t) => t.approvalStatus === TEAM_APPROVAL_STATUS.PENDING).length,
    approved: teams.filter((t) => t.approvalStatus === TEAM_APPROVAL_STATUS.APPROVED).length,
    rejected: teams.filter((t) => t.approvalStatus === TEAM_APPROVAL_STATUS.REJECTED).length,
  };

  // Top requested skills
  const skillMap = new Map();
  for (const t of teams) {
    for (const skill of t.requiredSkills || []) {
      skillMap.set(skill, (skillMap.get(skill) || 0) + 1);
    }
  }
  const skillsDemand = Array.from(skillMap.entries())
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Daily team formation trend
  const trendMap = new Map();
  for (const t of teams) {
    const day = new Date(t.createdAt).toISOString().slice(0, 10);
    trendMap.set(day, (trendMap.get(day) || 0) + 1);
  }
  const formationTrend = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, teams: count }));

  return {
    event,
    summary: {
      totalTeams,
      totalMembers,
      totalCapacity,
      seatUtilizationPercent: totalCapacity > 0 ? Math.round((totalMembers / totalCapacity) * 100) : 0,
      averageTeamSize: totalTeams > 0 ? Number((totalMembers / totalTeams).toFixed(2)) : 0,
      fullTeams,
      recruitingTeams,
      lockedTeams,
    },
    approvalBreakdown,
    skillsDemand,
    formationTrend,
    inviteCounts,
    joinRequestCounts,
  };
}

export async function getEventTeams(eventId, actor, filters = {}) {
  await assertOrganiserAccess(eventId, actor);
  const query = {
    eventId,
    moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED },
  };
  if (filters.approvalStatus) {
    query.approvalStatus = filters.approvalStatus;
  }

  return TeamModel.find(query)
    .populate('captainId', 'name email')
    .sort({ createdAt: -1 })
    .lean();
}

export async function reviewTeamApproval(teamId, actor, { approvalStatus, approvalNote }) {
  const team = await TeamModel.findById(teamId);
  if (!team) {
    throw new ApiError(404, 'Team not found.');
  }

  await assertOrganiserAccess(team.eventId, actor);

  team.approvalStatus = approvalStatus;
  team.approvalNote = approvalNote || '';
  team.reviewedBy = actor.id;
  team.reviewedAt = new Date();
  await team.save();

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_UPDATED,
    { teamId: team._id, eventId: team.eventId, action: 'approval_updated', team },
    [SOCKET_ROOMS.team(team._id), SOCKET_ROOMS.event(team.eventId)]
  );
  emitSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      type: 'team_approval',
      teamId: team._id,
      message: `Your team "${team.name}" was ${approvalStatus}.`,
    },
    [SOCKET_ROOMS.user(team.captainId)]
  );

  return team;
}

export async function setEventTeamsLock(eventId, actor, { isLocked, lockReason }) {
  await assertOrganiserAccess(eventId, actor);

  const update = isLocked
    ? {
        $set: {
          isLocked: true,
          lockedAt: new Date(),
          lockReason: lockReason || 'Locked by event organiser',
        },
      }
    : {
        $set: {
          isLocked: false,
          lockedAt: null,
          lockReason: null,
        },
      };

  const result = await TeamModel.updateMany(
    { eventId, moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED } },
    update
  );

  emitSocketEvent(
    SOCKET_EVENTS.TEAM_LOCKED,
    { eventId, isLocked, lockReason },
    [SOCKET_ROOMS.event(eventId)]
  );

  return { modifiedCount: result.modifiedCount, isLocked };
}

export async function exportEventTeamsCsv(eventId, actor) {
  const event = await assertOrganiserAccess(eventId, actor);

  const teams = await TeamModel.find({
    eventId,
    moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED },
  })
    .populate('captainId', 'name email')
    .sort({ name: 1 })
    .lean();

  const teamIds = teams.map((t) => t._id);
  const memberships = await MembershipModel.find({
    teamId: { $in: teamIds },
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
    .populate('userId', 'name email skills')
    .lean();

  const headers = [
    { key: 'event', label: 'Event' },
    { key: 'teamName', label: 'Team Name' },
    { key: 'approvalStatus', label: 'Approval Status' },
    { key: 'moderationStatus', label: 'Moderation Status' },
    { key: 'locked', label: 'Locked' },
    { key: 'currentSize', label: 'Current Size' },
    { key: 'maxSize', label: 'Max Size' },
    { key: 'captainName', label: 'Captain Name' },
    { key: 'captainEmail', label: 'Captain Email' },
    { key: 'members', label: 'Members' },
    { key: 'requiredSkills', label: 'Required Skills' },
    { key: 'createdAt', label: 'Created At' },
  ];

  const rows = teams.map((team) => {
    const teamMembers = memberships
      .filter((m) => String(m.teamId) === String(team._id))
      .map((m) => `${m.userId?.name || 'Unknown'} (${m.role}) <${m.userId?.email || ''}>`)
      .join('; ');

    return {
      event: event.title,
      teamName: team.name,
      approvalStatus: team.approvalStatus,
      moderationStatus: team.moderationStatus,
      locked: team.isLocked ? 'Yes' : 'No',
      currentSize: team.currentSize,
      maxSize: team.maxSize,
      captainName: team.captainId?.name || '',
      captainEmail: team.captainId?.email || '',
      members: teamMembers,
      requiredSkills: (team.requiredSkills || []).join(', '),
      createdAt: new Date(team.createdAt).toISOString(),
    };
  });

  return {
    filename: `teamup-${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-teams.csv`,
    csv: toCsv(headers, rows),
  };
}
