import mongoose from 'mongoose';
import { MatchingError } from './errors.js';
import { dispatchNewMatchEvents, fetchUnreadCountsForMatches } from './matching.events.js';
import { Match, buildPairKey } from './models/Match.js';
import { Swipe } from './models/Swipe.js';
import { getExternalModels } from './models/externalModels.js';
import { scorePair, scoreTeam } from './score.js';

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) return new mongoose.Types.ObjectId(String(id));
  throw new MatchingError(`Invalid ObjectId: ${id}`, 400, 'INVALID_ID');
}

/**
 * Computes compatibility metadata for a newly created match document.
 */
async function computeMatchScoreMetadata({ eventObjId, userAId, userBId, targetType, teamObjId }) {
  const { User, Team } = getExternalModels();
  const [userA, userB, team] = await Promise.all([
    User.findById(userAId)
      .select('roles needs interests availability experienceLevel college city')
      .lean(),
    User.findById(userBId)
      .select('roles needs interests availability experienceLevel college city')
      .lean(),
    targetType === 'TEAM' && teamObjId
      ? Team.findById(teamObjId)
          .select('filledRoles openRoles interests availability avgExperienceLevel college city')
          .lean()
      : null,
  ]);

  if (!userA || !userB) {
    return {
      compatibilityScore: 0,
      scoreBreakdown: {
        complementarity: 0,
        interests: 0,
        availability: 0,
        experience: 0,
        proximity: 0,
      },
      reasons: [],
      eventId: eventObjId,
    };
  }

  const scored =
    targetType === 'TEAM' && team
      ? scoreTeam(team, userB, userA)
      : scorePair(userA, userB);

  return {
    compatibilityScore: scored.total,
    scoreBreakdown: scored.parts,
    reasons: scored.reasons,
  };
}

/**
 * Concurrency-safe match creation using canonical `pairKey` + MongoDB unique index
 * `{ eventId: 1, pairKey: 1 }` and atomic upsert metadata (`includeResultMetadata`).
 *
 * Guarantees that under simultaneous mutual LIKEs, ONLY ONE request inserts the match
 * and ONLY ONE request dispatches `match:new` and creates the logical chat conversation.
 */
export async function createMatchAtomically({
  eventId,
  userAId,
  userBId,
  initiatorId,
  targetType = 'USER',
  teamId = null,
}) {
  const eventObjId = toObjectId(eventId);
  const aObjId = toObjectId(userAId);
  const bObjId = toObjectId(userBId);
  const teamObjId = teamId ? toObjectId(teamId) : null;

  const sortedIds = [String(aObjId), String(bObjId)].sort();
  const sortedUsers = sortedIds.map((id) => new mongoose.Types.ObjectId(id));
  const pairKey = buildPairKey(aObjId, bObjId, targetType, teamObjId);

  // Fast path: if match already exists, return immediately without creating chat/notification
  const existing = await Match.findOne({ eventId: eventObjId, pairKey }).lean();
  if (existing) {
    return { match: existing, isNewMatch: false };
  }

  const scoreMeta = await computeMatchScoreMetadata({
    eventObjId,
    userAId: aObjId,
    userBId: bObjId,
    targetType,
    teamObjId,
  });

  const tentativeChatId = new mongoose.Types.ObjectId().toString();
  let matchDoc = null;
  let isNewMatch = false;

  try {
    const rawRes = await Match.findOneAndUpdate(
      { eventId: eventObjId, pairKey },
      {
        $setOnInsert: {
          eventId: eventObjId,
          pairKey,
          targetType,
          users: sortedUsers,
          teamId: teamObjId,
          initiatorId: toObjectId(initiatorId || userAId),
          compatibilityScore: scoreMeta.compatibilityScore,
          scoreBreakdown: scoreMeta.scoreBreakdown,
          reasons: scoreMeta.reasons,
          chatConversationId: tentativeChatId,
          notificationDispatched: false,
          status: 'ACTIVE',
        },
      },
      {
        upsert: true,
        new: true,
        includeResultMetadata: true,
      }
    );

    matchDoc = rawRes?.value || rawRes;
    isNewMatch = Boolean(rawRes?.lastErrorObject && rawRes.lastErrorObject.updatedExisting === false);
  } catch (err) {
    // Handle E11000 duplicate-key race gracefully by returning the winning match doc
    if (err?.code === 11000) {
      const winner = await Match.findOne({ eventId: eventObjId, pairKey }).lean();
      if (!winner) throw err;
      return { match: winner, isNewMatch: false };
    }
    throw err;
  }

  if (isNewMatch && matchDoc) {
    const { chatConversationId } = await dispatchNewMatchEvents(matchDoc);
    const updated = await Match.findOneAndUpdate(
      { _id: matchDoc._id },
      {
        $set: {
          chatConversationId,
          notificationDispatched: true,
        },
      },
      { new: true }
    ).lean();
    return { match: updated || matchDoc, isNewMatch: true };
  }

  return {
    match: typeof matchDoc?.toObject === 'function' ? matchDoc.toObject() : matchDoc,
    isNewMatch: false,
  };
}

/**
 * Reconciliation helper for recovering from partial failures between swipe persistence,
 * match creation, or notification dispatch.
 */
export async function reconcileMatches(eventId = null) {
  const query = { notificationDispatched: false };
  if (eventId) query.eventId = toObjectId(eventId);

  const undispatched = await Match.find(query).lean();
  let reconciledCount = 0;

  for (const m of undispatched) {
    // Atomically claim dispatch right so concurrent reconcilers cannot double-emit
    const claimed = await Match.findOneAndUpdate(
      { _id: m._id, notificationDispatched: false },
      { $set: { notificationDispatched: true } },
      { new: true }
    );
    if (!claimed) continue;

    try {
      const { chatConversationId } = await dispatchNewMatchEvents(claimed);
      if (chatConversationId !== claimed.chatConversationId) {
        await Match.updateOne({ _id: claimed._id }, { $set: { chatConversationId } });
      }
      reconciledCount += 1;
    } catch (err) {
      await Match.updateOne({ _id: claimed._id }, { $set: { notificationDispatched: false } });
      throw err;
    }
  }

  // Also check if any mutual USER LIKE swipes exist without a Match document
  const swipeFilter = { targetType: 'USER', action: { $in: ['LIKE', 'SUPER_LIKE'] } };
  if (eventId) swipeFilter.eventId = toObjectId(eventId);

  const likes = await Swipe.find(swipeFilter).select('eventId fromUser targetId').lean();
  const likeSet = new Set(likes.map((s) => `${s.eventId}:${s.fromUser}:${s.targetId}`));
  const seenPairs = new Set();

  for (const s of likes) {
    const reverseKey = `${s.eventId}:${s.targetId}:${s.fromUser}`;
    if (!likeSet.has(reverseKey)) continue;

    const pairKey = buildPairKey(s.fromUser, s.targetId, 'USER');
    const dedupKey = `${s.eventId}:${pairKey}`;
    if (seenPairs.has(dedupKey)) continue;
    seenPairs.add(dedupKey);

    const { isNewMatch } = await createMatchAtomically({
      eventId: s.eventId,
      userAId: s.fromUser,
      userBId: s.targetId,
      initiatorId: s.fromUser,
      targetType: 'USER',
    });
    if (isNewMatch) reconciledCount += 1;
  }

  return { reconciledCount };
}

/**
 * Lists all matches for the authenticated user, enriched with counterpart profile/team
 * and unread counts supplied by Member 4's real-time hook.
 */
export async function getMatchesForUser(userId, filters = {}) {
  const userObjId = toObjectId(userId);
  const { User, Team, Event } = getExternalModels();

  const query = {
    users: userObjId,
    status: filters.status || { $ne: 'BLOCKED' },
  };
  if (filters.eventId) {
    query.eventId = toObjectId(filters.eventId);
  }

  const matches = await Match.find(query).sort({ updatedAt: -1 }).lean();
  if (matches.length === 0) {
    return { matches: [], count: 0 };
  }

  const counterpartIds = new Set();
  const teamIds = new Set();
  const eventIds = new Set();
  const matchIds = matches.map((m) => String(m._id));

  for (const m of matches) {
    eventIds.add(String(m.eventId));
    if (m.teamId) teamIds.add(String(m.teamId));
    for (const u of m.users || []) {
      if (String(u) !== String(userObjId)) {
        counterpartIds.add(String(u));
      }
    }
  }

  const [counterparts, teams, events, unreadCounts] = await Promise.all([
    counterpartIds.size > 0
      ? User.find({ _id: { $in: Array.from(counterpartIds).map(toObjectId) } })
          .select('name avatarUrl roles skills interests college city bio experienceLevel')
          .lean()
      : [],
    teamIds.size > 0
      ? Team.find({ _id: { $in: Array.from(teamIds).map(toObjectId) } })
          .select('name filledRoles openRoles interests memberCount maxSize')
          .lean()
      : [],
    Event.find({ _id: { $in: Array.from(eventIds).map(toObjectId) } })
      .select('title')
      .lean(),
    fetchUnreadCountsForMatches(userObjId, matchIds),
  ]);

  const userMap = new Map(counterparts.map((u) => [String(u._id), u]));
  const teamMap = new Map(teams.map((t) => [String(t._id), t]));
  const eventMap = new Map(events.map((e) => [String(e._id), e]));

  const enriched = matches.map((m) => {
    const partnerId = (m.users || []).map(String).find((id) => id !== String(userObjId));
    const partner = partnerId ? userMap.get(partnerId) || null : null;
    const team = m.teamId ? teamMap.get(String(m.teamId)) || null : null;
    const event = eventMap.get(String(m.eventId)) || null;

    return {
      _id: String(m._id),
      eventId: String(m.eventId),
      eventTitle: event?.title || null,
      targetType: m.targetType,
      pairKey: m.pairKey,
      compatibilityScore: m.compatibilityScore,
      scoreBreakdown: m.scoreBreakdown,
      reasons: m.reasons || [],
      chatConversationId: m.chatConversationId,
      unreadCount: Number(unreadCounts[String(m._id)] ?? 0),
      status: m.status,
      partner: partner
        ? {
            _id: String(partner._id),
            name: partner.name,
            avatarUrl: partner.avatarUrl || '',
            roles: partner.roles || [],
            skills: partner.skills || [],
            interests: partner.interests || [],
            college: partner.college || '',
            city: partner.city || '',
            bio: partner.bio || '',
            experienceLevel: partner.experienceLevel,
          }
        : null,
      team: team
        ? {
            _id: String(team._id),
            name: team.name,
            filledRoles: team.filledRoles || [],
            openRoles: team.openRoles || [],
          }
        : null,
      lastMessageAt: m.lastMessageAt,
      createdAt: m.createdAt,
    };
  });

  return { matches: enriched, count: enriched.length };
}

/**
 * Fetches a single match by ID, verifying the requesting user is part of the match.
 */
export async function getMatchById(matchId, userId) {
  const matchObjId = toObjectId(matchId);
  const userObjId = toObjectId(userId);

  const match = await Match.findById(matchObjId).lean();
  if (!match) {
    throw new MatchingError('Match not found', 404, 'MATCH_NOT_FOUND');
  }

  const isParticipant = (match.users || []).some((u) => String(u) === String(userObjId));
  if (!isParticipant) {
    throw new MatchingError('Forbidden: you are not part of this match', 403, 'FORBIDDEN');
  }

  const { matches } = await getMatchesForUser(userObjId, { eventId: match.eventId });
  return matches.find((m) => m._id === String(match._id)) || {
    ...match,
    _id: String(match._id),
    eventId: String(match.eventId),
  };
}

/**
 * Returns per-event matching statistics (likes sent, passes sent, active cooldowns,
 * and mutual matches count) for the authenticated user.
 */
export async function getMatchingStatsForUser(eventId, userId, { now = new Date() } = {}) {
  const eventObjId = toObjectId(eventId);
  const userObjId = toObjectId(userId);

  const [swipesSent, activeMatchCount] = await Promise.all([
    Swipe.find({ eventId: eventObjId, fromUser: userObjId })
      .select('action cooldownUntil')
      .lean(),
    Match.countDocuments({
      eventId: eventObjId,
      users: userObjId,
      status: { $ne: 'BLOCKED' },
    }),
  ]);

  let likesSent = 0;
  let superLikesSent = 0;
  let passesSent = 0;
  let activePassCooldowns = 0;

  for (const s of swipesSent) {
    if (s.action === 'LIKE') likesSent += 1;
    else if (s.action === 'SUPER_LIKE') superLikesSent += 1;
    else if (s.action === 'PASS') {
      passesSent += 1;
      if (s.cooldownUntil && new Date(s.cooldownUntil).getTime() > now.getTime()) {
        activePassCooldowns += 1;
      }
    }
  }

  return {
    eventId: String(eventObjId),
    likesSent,
    superLikesSent,
    passesSent,
    activePassCooldowns,
    matchesCount: activeMatchCount,
  };
}
