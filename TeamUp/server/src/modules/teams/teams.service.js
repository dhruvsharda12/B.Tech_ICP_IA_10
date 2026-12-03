import mongoose from 'mongoose';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;

export function createTeamsService({ Team, Event, User, Invite, publisher }) {
  async function syncDeadlineLock(team, event) {
    if (!team || !event) return team;
    if (team.status !== 'LOCKED' && new Date(event.teamDeadline).getTime() <= Date.now()) {
      await Team.updateOne({ _id: team._id, status: { $ne: 'LOCKED' } }, { $set: { status: 'LOCKED' } });
      team.status = 'LOCKED';
    }
    return team;
  }

  async function hydrateTeam(team) {
    const memberIds = (team.members ?? []).map((m) => m.userId);
    const users = memberIds.length
      ? await User.find({ _id: { $in: memberIds } })
        .select('_id name displayName username photoUrl headline roles')
        .lean()
      : [];
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    return {
      id: String(team._id),
      eventId: String(team.eventId),
      name: team.name,
      description: team.description ?? '',
      captainId: String(team.captainId),
      maxSize: team.maxSize,
      openRoles: team.openRoles ?? [],
      status: team.status,
      createdAt: team.createdAt,
      members: (team.members ?? []).map((m) => {
        const u = userMap.get(String(m.userId));
        return {
          userId: String(m.userId),
          role: m.role,
          joinedAt: m.joinedAt,
          displayName: u?.displayName || u?.name || 'Builder',
          username: u?.username ?? '',
          photoUrl: u?.photoUrl ?? '',
          headline: u?.headline ?? '',
          isCaptain: String(m.userId) === String(team.captainId),
        };
      }),
    };
  }

  async function createTeam(userId, { eventId, name, description = '', role, maxSize, openRoles = [] }) {
    const uid = new ObjectId(userId);
    const eid = new ObjectId(eventId);
    const event = await Event.findById(eid).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    if (new Date(event.teamDeadline).getTime() <= Date.now()) {
      throw new ApiError(409, 'EVENT_DEADLINE_PASSED', 'Team formation deadline has passed');
    }

    const inEvent = (event.participants ?? []).some((p) => String(p.userId) === userId);
    if (!inEvent) throw new ApiError(403, 'NOT_IN_EVENT', 'Join this hackathon before creating a team');

    const existing = await Team.exists({ eventId: eid, 'members.userId': uid });
    if (existing) throw new ApiError(409, 'ALREADY_IN_TEAM', 'You are already in a team for this event');

    const resolvedMax = maxSize ?? event.teamMax;
    if (resolvedMax < event.teamMin || resolvedMax > event.teamMax) {
      throw new ApiError(
        400,
        'INVALID_TEAM_SIZE',
        `Team size must be between ${event.teamMin} and ${event.teamMax} for this hackathon`,
      );
    }

    const team = await Team.create({
      eventId: eid,
      name: name.trim(),
      description: description.trim(),
      captainId: uid,
      members: [{ userId: uid, role, joinedAt: new Date() }],
      maxSize: resolvedMax,
      openRoles: [...new Set(openRoles)],
      status: resolvedMax <= 1 ? 'FULL' : 'OPEN',
    }).catch((error) => {
      if (error?.code === 11000) throw new ApiError(409, 'ALREADY_IN_TEAM', 'You are already in a team for this event');
      throw error;
    });

    return hydrateTeam(team.toObject());
  }

  async function getTeam(teamId, viewerId) {
    const team = await Team.findById(teamId).lean();
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    const event = await Event.findById(team.eventId).lean();
    await syncDeadlineLock(team, event);
    const hydrated = await hydrateTeam(team);

    const isMember = viewerId && hydrated.members.some((m) => m.userId === viewerId);
    const isCaptain = viewerId && hydrated.captainId === viewerId;

    let invites = [];
    let requests = [];
    if (isMember) {
      const pending = await Invite.find({ teamId: team._id, status: 'PENDING' }).sort({ createdAt: -1 }).lean();
      const targetUserIds = [...new Set(pending.map((p) => p.userId))];
      const targetUsers = targetUserIds.length
        ? await User.find({ _id: { $in: targetUserIds } }).select('_id name displayName username roles').lean()
        : [];
      const uMap = new Map(targetUsers.map((u) => [String(u._id), u]));

      for (const item of pending) {
        const u = uMap.get(String(item.userId));
        const view = {
          id: String(item._id),
          kind: item.kind,
          userId: String(item.userId),
          displayName: u?.displayName || u?.name || 'Builder',
          username: u?.username ?? '',
          role: item.role,
          status: item.status,
          expiresAt: item.expiresAt,
          createdAt: item.createdAt,
        };
        if (item.kind === 'INVITE') invites.push(view);
        else if (isCaptain) requests.push(view);
      }
    }

    return {
      ...hydrated,
      eventName: event?.name ?? 'Hackathon',
      teamDeadline: event?.teamDeadline ?? null,
      invites,
      requests,
    };
  }

  async function listMyTeams(userId) {
    const teams = await Team.find({ 'members.userId': new ObjectId(userId) }).sort({ createdAt: -1 }).lean();
    return Promise.all(teams.map(hydrateTeam));
  }

  async function updateOpenRoles(teamId, actorId, openRoles) {
    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    const event = await Event.findById(team.eventId).lean();
    await syncDeadlineLock(team, event);
    if (team.status === 'LOCKED') throw new ApiError(409, 'TEAM_LOCKED', 'Team is locked');
    if (String(team.captainId) !== actorId) {
      throw new ApiError(403, 'NOT_CAPTAIN', 'Only the team captain can update open roles');
    }
    if (team.status === 'LOCKED') throw new ApiError(409, 'TEAM_LOCKED', 'Team is locked');
    team.openRoles = [...new Set(openRoles)];
    await team.save();
    return hydrateTeam(team.toObject());
  }

  async function leaveTeam(teamId, userId) {
    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    const event = await Event.findById(team.eventId).lean();
    await syncDeadlineLock(team, event);
    if (team.status === 'LOCKED') {
      throw new ApiError(409, 'TEAM_LOCKED', 'Teams are locked after the event deadline');
    }

    const isMember = team.members.some((m) => String(m.userId) === userId);
    if (!isMember) throw new ApiError(403, 'NOT_IN_TEAM', 'You are not a member of this team');

    team.members = team.members.filter((m) => String(m.userId) !== userId);
    if (!team.members.length) {
      await Team.deleteOne({ _id: team._id });
      await Invite.updateMany({ teamId: team._id, status: 'PENDING' }, { $set: { status: 'EXPIRED' } });
      return { disbanded: true, teamId };
    }

    if (String(team.captainId) === userId) {
      team.captainId = team.members[0].userId;
    }
    if (team.status === 'FULL' && team.members.length < team.maxSize) {
      team.status = 'OPEN';
    }
    await team.save();

    if (publisher) {
      await Promise.all(
        team.members.map((m) =>
          publisher.publish({
            recipientId: String(m.userId),
            type: 'TEAM_UPDATED',
            dedupeKey: `team-leave:${teamId}:${userId}:${Date.now()}:${m.userId}`,
            payload: { teamId, teamName: team.name, peerId: userId, message: 'A member left the team' },
          }).catch(() => {}),
        ),
      );
    }

    return { disbanded: false, team: await hydrateTeam(team.toObject()) };
  }

  async function transferCaptain(teamId, actorId, newCaptainId) {
    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, 'TEAM_NOT_FOUND', 'Team not found');
    const event = await Event.findById(team.eventId).lean();
    await syncDeadlineLock(team, event);
    if (team.status === 'LOCKED') throw new ApiError(409, 'TEAM_LOCKED', 'Team is locked');
    if (String(team.captainId) !== actorId) {
      throw new ApiError(403, 'NOT_CAPTAIN', 'Only the captain can transfer captaincy');
    }
    const targetMember = team.members.find((m) => String(m.userId) === newCaptainId);
    if (!targetMember) {
      throw new ApiError(400, 'NOT_TEAM_MEMBER', 'New captain must be a current team member');
    }
    team.captainId = targetMember.userId;
    await team.save();
    return hydrateTeam(team.toObject());
  }

  return { createTeam, getTeam, listMyTeams, updateOpenRoles, leaveTeam, transferCaptain, hydrateTeam };
}
