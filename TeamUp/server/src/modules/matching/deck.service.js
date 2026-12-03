import mongoose from 'mongoose';
import { PASS_COOLDOWN_DAYS } from '../../shared/constants/index.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { buildRoleAffinity, rerankCandidates } from './rerank.js';
import { scorePair, scoreTeam } from './score.js';

const { ObjectId } = mongoose.Types;
const PAGE_LIMIT = 20;
const DECK_CAP = 50;
const CANDIDATE_FETCH_LIMIT = 500;

function encodeOffset(offset) {
  return Buffer.from(JSON.stringify({ offset })).toString('base64url');
}

function decodeOffset(cursor) {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    return Number.isInteger(parsed?.offset) && parsed.offset >= 0 ? parsed.offset : 0;
  } catch {
    return 0;
  }
}

export function createDeckService({ User, Event, Swipe, Team, DeckImpression, deckCache, safety }) {
  async function getDeck(userId, eventId, { cursor, role, minSkill, availability, mode, includeCooldown } = {}) {
    const uid = new ObjectId(userId);
    const eid = new ObjectId(eventId);

    const [viewer, event] = await Promise.all([
      User.findById(uid).select(
        '_id name displayName roles skills interests availability experienceLevel college city profileVersion isBanned completeness',
      ).lean(),
      Event.findById(eid).lean(),
    ]);

    if (!viewer || viewer.isBanned) throw new ApiError(401, 'INVALID_ACCOUNT', 'Account unavailable');
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Hackathon event not found');

    const viewerParticipant = (event.participants ?? []).find((p) => String(p.userId) === userId);
    if (!viewerParticipant) {
      throw new ApiError(403, 'NOT_IN_EVENT', 'Join this hackathon before browsing the deck');
    }

    if (new Date(event.teamDeadline).getTime() <= Date.now()) {
      throw new ApiError(409, 'EVENT_DEADLINE_PASSED', 'Team formation deadline has passed');
    }
    if ((viewer.completeness ?? 0) < 60) {
      throw new ApiError(403, 'PROFILE_INCOMPLETE', 'Complete your profile before swiping');
    }
    const revision = safety?.deckRevision ? await safety.deckRevision(userId) : 0;
    const filters = { role, minSkill, availability, mode, includeCooldown: Boolean(includeCooldown) };
    const cacheParams = {
      eventId,
      userId,
      revision,
      profileVersion: viewer.profileVersion ?? 0,
      filters,
    };

    let rankedDeck = await deckCache.get(cacheParams);
    const excludedUserIds = safety?.excludedIds ? await safety.excludedIds(userId) : [];
    const excludedSet = new Set(excludedUserIds);

    if (!rankedDeck) {
      const cooldownCutoff = new Date(Date.now() - PASS_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
      const [swipes, fullTeams, myTeam, impressions, openTeams] = await Promise.all([
        Swipe.find({ eventId: eid, fromUser: uid }).select('targetType targetId action createdAt').lean(),
        Team.find({ eventId: eid, status: 'FULL' }).select('members.userId').lean(),
        Team.findOne({ eventId: eid, 'members.userId': uid }).select('_id').lean(),
        DeckImpression.find({ eventId: eid, viewerId: uid }).select('targetId count').lean(),
        Team.find({ eventId: eid, status: 'OPEN' })
          .select('_id name description captainId members maxSize openRoles')
          .lean(),
      ]);

      const swipedUserIds = new Set();
      const swipedTeamIds = new Set();
      const likedTargetIds = [];

      for (const swipe of swipes) {
        const targetStr = String(swipe.targetId);
        if (swipe.action === 'LIKE' || swipe.action === 'SUPER') {
          if (swipe.targetType === 'USER') likedTargetIds.push(swipe.targetId);
        }
        const isExpiredPass = includeCooldown && swipe.action === 'PASS' && new Date(swipe.createdAt) < cooldownCutoff;
        if (isExpiredPass) continue;
        if (swipe.targetType === 'USER') swipedUserIds.add(targetStr);
        if (swipe.targetType === 'TEAM') swipedTeamIds.add(targetStr);
      }

      const fullTeamUsers = new Set(
        fullTeams.flatMap((team) => (team.members ?? []).map((m) => String(m.userId))),
      );

      const participantMap = new Map(
        (event.participants ?? []).map((p) => [String(p.userId), p]),
      );

      const candidateObjectIds = [...participantMap.keys()]
        .filter((id) =>
          id !== userId
          && !excludedSet.has(id)
          && !swipedUserIds.has(id)
          && !fullTeamUsers.has(id))
        .slice(0, CANDIDATE_FETCH_LIMIT)
        .map((id) => new ObjectId(id));

      const userQuery = {
        _id: { $in: candidateObjectIds },
        isBanned: { $ne: true },
        role: 'BUILDER',
      };
      if (role) userQuery.roles = role;
      if (availability) userQuery.availability = availability;

      const projection = '_id name displayName photoUrl headline wantToBuild skills roles interests availability experienceLevel college city lastActiveAt';
      const [rawUsers, likedUsers] = await Promise.all([
        candidateObjectIds.length ? User.find(userQuery).select(projection).lean() : Promise.resolve([]),
        likedTargetIds.length
          ? User.find({ _id: { $in: likedTargetIds.slice(-30) } }).select('roles').lean()
          : Promise.resolve([]),
      ]);

      const roleAffinity = buildRoleAffinity(likedUsers.map((u) => u.roles));
      const impressionMap = new Map(impressions.map((imp) => [String(imp.targetId), imp.count]));

      const scoredUsers = [];
      for (const candidate of rawUsers) {
        const id = String(candidate._id);
        const pInfo = participantMap.get(id);
        if (mode && pInfo?.mode && pInfo.mode !== 'HYBRID' && pInfo.mode !== mode) continue;
        if (minSkill) {
          const topLevel = Math.max(0, ...(candidate.skills ?? []).map((s) => s.level ?? 0));
          if (topLevel < Number(minSkill)) continue;
        }
        const scoreResult = scorePair(
          { ...viewer, needs: viewerParticipant.needs ?? [] },
          { ...candidate, needs: pInfo?.needs ?? [] },
        );
        scoredUsers.push({
          type: 'USER',
          id,
          name: candidate.displayName || candidate.name,
          photoUrl: candidate.photoUrl ?? '',
          headline: candidate.headline ?? '',
          wantToBuild: candidate.wantToBuild ?? '',
          roles: candidate.roles ?? [],
          topSkills: [...(candidate.skills ?? [])]
            .sort((a, b) => (b.level ?? 0) - (a.level ?? 0))
            .slice(0, 4)
            .map((s) => ({ name: s.name, level: s.level })),
          interests: candidate.interests ?? [],
          availability: candidate.availability ?? [],
          experienceLevel: candidate.experienceLevel ?? 2,
          college: candidate.college ?? '',
          city: candidate.city ?? '',
          mode: pInfo?.mode ?? 'HYBRID',
          lastActiveAt: candidate.lastActiveAt,
          scoreResult,
        });
      }

      // Team cards for builders not yet in a team when their roles cover team openRoles (P1 TEAM-2)
      const scoredTeams = [];
      if (!myTeam && openTeams.length) {
        const eligibleTeams = openTeams.filter((team) => {
          const teamId = String(team._id);
          if (swipedTeamIds.has(teamId)) return false;
          if (excludedSet.has(String(team.captainId))) return false;
          const openRoles = team.openRoles ?? [];
          if (role && !openRoles.includes(role)) return false;
          return openRoles.some((r) => (viewer.roles ?? []).includes(r));
        });
        const captainIds = eligibleTeams.map((t) => t.captainId);
        const captains = captainIds.length
          ? await User.find({ _id: { $in: captainIds }, isBanned: { $ne: true } })
            .select('_id name displayName interests availability experienceLevel college city lastActiveAt')
            .lean()
          : [];
        const captainMap = new Map(captains.map((c) => [String(c._id), c]));

        for (const team of eligibleTeams) {
          const captain = captainMap.get(String(team.captainId));
          if (!captain) continue;
          const scoreResult = scoreTeam(team, captain, viewer);
          scoredTeams.push({
            type: 'TEAM',
            id: String(team._id),
            name: team.name,
            headline: team.description || `Looking for ${team.openRoles.join(', ')}`,
            roles: team.openRoles ?? [],
            topSkills: [],
            interests: captain.interests ?? [],
            availability: captain.availability ?? [],
            memberCount: team.members?.length ?? 1,
            maxSize: team.maxSize,
            captainName: captain.displayName || captain.name,
            lastActiveAt: captain.lastActiveAt,
            scoreResult,
          });
        }
      }

      rankedDeck = rerankCandidates([...scoredUsers, ...scoredTeams], {
        impressions: impressionMap,
        roleAffinity,
      })
        .slice(0, DECK_CAP)
        .map(({ scoreResult: _sr, lastActiveAt: _la, ...publicItem }) => publicItem);

      await deckCache.set(cacheParams, rankedDeck);
    }

    // Always re-apply block exclusion before returning cached items
    const userIds = rankedDeck.filter((item) => item.type === 'USER').map((item) => item.id);
    const teamIds = rankedDeck.filter((item) => item.type === 'TEAM').map((item) => item.id);
    const [eligibleUsers, eligibleTeams, fullTeams, currentSwipes, myTeam] = await Promise.all([
      User.find({ _id: { $in: userIds }, role: 'BUILDER', isBanned: { $ne: true } }).select('_id').lean(),
      Team.find({ _id: { $in: teamIds }, eventId: eid, status: 'OPEN', $expr: { $lt: [{ $size: '$members' }, '$maxSize'] } }).select('_id captainId').lean(),
      Team.find({ eventId: eid, $expr: { $gte: [{ $size: '$members' }, '$maxSize'] } }).select('members.userId').lean(),
      Swipe.find({ eventId: eid, fromUser: uid }).select('targetType targetId action createdAt').lean(),
      Team.exists({ eventId: eid, 'members.userId': uid }),
    ]);
    const fullUserIds = new Set(fullTeams.flatMap((team) => team.members.map((m) => String(m.userId))));
    const participantIds = new Set((event.participants ?? []).map((p) => String(p.userId)));
    const validUsers = new Set(eligibleUsers.map((u) => String(u._id)));
    const validTeams = new Set(eligibleTeams.filter((t) => !excludedSet.has(String(t.captainId))).map((t) => String(t._id)));
    const cutoff = Date.now() - PASS_COOLDOWN_DAYS * 86400000;
    const acted = new Set(currentSwipes.filter((s) => !(includeCooldown && s.action === 'PASS' && new Date(s.createdAt).getTime() < cutoff)).map((s) => s.targetType + ':' + s.targetId));
    const safeDeck = rankedDeck.filter((item) => !excludedSet.has(item.id) && !acted.has(item.type + ':' + item.id) &&
      (item.type === 'USER' ? validUsers.has(item.id) && participantIds.has(item.id) && !fullUserIds.has(item.id) : !myTeam && validTeams.has(item.id)));
    const offset = decodeOffset(cursor);
    const items = safeDeck.slice(offset, offset + PAGE_LIMIT);
    const nextOffset = offset + PAGE_LIMIT;

    if (items.length) {
      const ops = items.map((item) => ({
        updateOne: {
          filter: { eventId: eid, viewerId: uid, targetId: new ObjectId(item.id) },
          update: { $inc: { count: 1 }, $set: { updatedAt: new Date() } },
          upsert: true,
        },
      }));
      void DeckImpression.bulkWrite(ops, { ordered: false }).catch(() => {});
    }

    return {
      items,
      nextCursor: nextOffset < safeDeck.length ? encodeOffset(nextOffset) : null,
      totalRanked: safeDeck.length,
    };
  }

  return { getDeck };
}
