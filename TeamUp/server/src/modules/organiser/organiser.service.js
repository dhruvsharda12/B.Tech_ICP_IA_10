import mongoose from 'mongoose';
import { TEAM_ROLES } from '../../shared/constants/index.js';
import { ApiError } from '../../shared/errors/ApiError.js';

const { ObjectId } = mongoose.Types;

function sanitizeCsvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function createOrganiserService({ Event, Team, User, publisher }) {
  async function loadAuthorizedEvent(eventId, actor) {
    const event = await Event.findById(eventId).lean();
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');
    if (actor.role !== 'ADMIN' && String(event.organiserId) !== actor.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Only the event organiser or admin can access these stats');
    }
    return event;
  }

  async function getEventStats(eventId, actor) {
    const event = await loadAuthorizedEvent(eventId, actor);
    const eid = new ObjectId(eventId);
    const participantIds = (event.participants ?? []).map((p) => p.userId);

    const [teams, users] = await Promise.all([
      Team.find({ eventId: eid }).sort({ createdAt: -1 }).lean(),
      participantIds.length
        ? User.find({ _id: { $in: participantIds } })
          .select('_id name displayName email username roles headline college city completeness')
          .lean()
        : Promise.resolve([]),
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const teamedUserIds = new Set(
      teams.flatMap((team) => (team.members ?? []).map((m) => String(m.userId))),
    );

    const supplyCount = new Map(TEAM_ROLES.map((r) => [r, 0]));
    const demandCount = new Map(TEAM_ROLES.map((r) => [r, 0]));

    for (const participant of event.participants ?? []) {
      const u = userMap.get(String(participant.userId));
      for (const role of u?.roles ?? []) {
        supplyCount.set(role, (supplyCount.get(role) ?? 0) + 1);
      }
      for (const need of participant.needs ?? []) {
        demandCount.set(need, (demandCount.get(need) ?? 0) + 1);
      }
    }
    for (const team of teams) {
      for (const openRole of team.openRoles ?? []) {
        demandCount.set(openRole, (demandCount.get(openRole) ?? 0) + 1);
      }
    }

    const soloBuilders = (event.participants ?? [])
      .filter((p) => !teamedUserIds.has(String(p.userId)))
      .map((p) => {
        const u = userMap.get(String(p.userId));
        return {
          id: String(p.userId),
          displayName: u?.displayName || u?.name || 'Builder',
          username: u?.username ?? '',
          roles: u?.roles ?? [],
          needs: p.needs ?? [],
          college: u?.college ?? '',
        };
      });

    const teamsView = teams.map((team) => ({
      id: String(team._id),
      name: team.name,
      status: team.status,
      maxSize: team.maxSize,
      memberCount: team.members?.length ?? 0,
      openRoles: team.openRoles ?? [],
      members: (team.members ?? []).map((m) => {
        const u = userMap.get(String(m.userId));
        return {
          userId: String(m.userId),
          displayName: u?.displayName || u?.name || 'Builder',
          role: m.role,
          isCaptain: String(m.userId) === String(team.captainId),
        };
      }),
    }));

    return {
      event: {
        id: String(event._id),
        name: event.name,
        teamMin: event.teamMin,
        teamMax: event.teamMax,
        teamDeadline: event.teamDeadline,
      },
      kpis: {
        buildersCount: participantIds.length,
        teamsFormed: teams.length,
        fullTeamsCount: teams.filter((t) => t.status === 'FULL').length,
        soloBuildersCount: soloBuilders.length,
      },
      roleDistribution: TEAM_ROLES.map((role) => ({
        role,
        supply: supplyCount.get(role) ?? 0,
        demand: demandCount.get(role) ?? 0,
      })),
      soloBuilders,
      teams: teamsView,
    };
  }

  async function exportTeamsCsv(eventId, actor) {
    const stats = await getEventStats(eventId, actor);
    const lines = ['Team Name,Status,Size,Open Roles,Members'];
    for (const team of stats.teams) {
      const membersStr = team.members.map((m) => `${m.displayName} (${m.role}${m.isCaptain ? ', Captain' : ''})`).join('; ');
      lines.push([
        sanitizeCsvCell(team.name),
        sanitizeCsvCell(team.status),
        sanitizeCsvCell(`${team.memberCount}/${team.maxSize}`),
        sanitizeCsvCell(team.openRoles.join(', ')),
        sanitizeCsvCell(membersStr),
      ].join(','));
    }
    return { filename: `teams-${eventId}.csv`, csv: lines.join('\n') };
  }

  async function broadcastAnnouncement(eventId, actor, { target = 'ALL', message }) {
    const event = await loadAuthorizedEvent(eventId, actor);
    const eid = new ObjectId(eventId);
    let recipientIds = (event.participants ?? []).map((p) => String(p.userId));

    if (target === 'SOLO') {
      const teams = await Team.find({ eventId: eid }).select('members.userId').lean();
      const teamed = new Set(teams.flatMap((t) => (t.members ?? []).map((m) => String(m.userId))));
      recipientIds = recipientIds.filter((id) => !teamed.has(id));
    }

    const batchId = Date.now().toString(36);
    if (publisher && recipientIds.length) {
      await Promise.all(
        recipientIds.map((recipientId) =>
          publisher.publish({
            recipientId,
            type: 'ANNOUNCEMENT',
            dedupeKey: `announce:${eventId}:${batchId}:${recipientId}`,
            payload: { eventId, message },
          }).catch(() => {}),
        ),
      );
    }

    return { sentCount: recipientIds.length, target };
  }

  return { getEventStats, exportTeamsCsv, broadcastAnnouncement };
}
