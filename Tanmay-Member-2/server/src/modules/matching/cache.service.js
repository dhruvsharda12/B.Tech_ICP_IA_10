import crypto from 'node:crypto';
import {
  generateRankedDeck,
  paginateRankedDeck,
  revalidateDeckItems,
} from './deck.service.js';
import { getExternalModels } from './models/externalModels.js';
import { getRedisClient } from './redis.client.js';

export const DECK_CACHE_TTL_SECONDS = 600;
const VERSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Deterministically normalizes and hashes active filters so equivalent filter objects
 * always produce the exact same cache key segment.
 */
export function serializeFiltersHash(filters = {}) {
  const normalized = {};
  const allowedKeys = ['targetType', 'roles', 'role', 'availability', 'skills', 'skill', 'requireCompleteProfile'];

  for (const key of allowedKeys) {
    const val = filters[key];
    if (val === undefined || val === null || val === '') continue;
    if (Array.isArray(val)) {
      const cleaned = val.map((v) => String(v).trim().toUpperCase()).filter(Boolean).sort();
      if (cleaned.length > 0) normalized[key] = cleaned;
    } else if (typeof val === 'string') {
      if (key === 'roles' || key === 'role' || key === 'availability' || key === 'skills' || key === 'skill') {
        const cleaned = val
          .split(',')
          .map((v) => v.trim().toUpperCase())
          .filter(Boolean)
          .sort();
        if (cleaned.length > 0) normalized[key] = cleaned;
      } else {
        normalized[key] = val.trim().toUpperCase();
      }
    } else {
      normalized[key] = val;
    }
  }

  const canonicalJson = JSON.stringify(
    Object.keys(normalized)
      .sort()
      .reduce((acc, k) => {
        acc[k] = normalized[k];
        return acc;
      }, {})
  );

  return crypto.createHash('sha256').update(canonicalJson).digest('hex').slice(0, 12);
}

export function buildDeckCacheKey({ eventId, userId, filters = {}, deckVersion = '1:1' }) {
  const filtersHash = serializeFiltersHash(filters);
  return `teamup:deck:${String(eventId)}:${String(userId)}:v${deckVersion}:${filtersHash}`;
}

function eventVersionKey(eventId) {
  return `teamup:deck:ver:event:${String(eventId)}`;
}

function userVersionKey(userId) {
  return `teamup:deck:ver:user:${String(userId)}`;
}

export async function getDeckVersion(eventId, userId, redis = getRedisClient()) {
  if (!redis) return '0:0';
  try {
    const [eVer, uVer] = await redis.mget(eventVersionKey(eventId), userVersionKey(userId));
    return `${Number(eVer) || 0}:${Number(uVer) || 0}`;
  } catch {
    return '0:0';
  }
}

async function bumpRedisKey(key, redis) {
  if (!redis) return false;
  try {
    await redis.incr(key);
    await redis.expire(key, VERSION_TTL_SECONDS);
    return true;
  } catch {
    return false;
  }
}

/**
 * Invalidation hooks covering all required state mutations:
 * - profile changes
 * - event needs/settings changes
 * - swipe or undo
 * - block or ban
 * - team membership changes
 */
export async function invalidateOnSwipe({ eventId, userId }, redis = getRedisClient()) {
  const bumpedUser = await bumpRedisKey(userVersionKey(userId), redis);
  return { bumpedUser, eventId: String(eventId) };
}

export async function invalidateOnUndo({ eventId, userId }, redis = getRedisClient()) {
  const bumpedUser = await bumpRedisKey(userVersionKey(userId), redis);
  return { bumpedUser, eventId: String(eventId) };
}

export async function invalidateOnEventChange(eventId, redis = getRedisClient()) {
  const { Event } = getExternalModels();
  await Event.updateOne({ _id: eventId }, { $inc: { deckVersion: 1 } }).catch(() => {});
  const bumpedEvent = await bumpRedisKey(eventVersionKey(eventId), redis);
  return { bumpedEvent };
}

export async function invalidateOnProfileChange(userId, eventIds = [], redis = getRedisClient()) {
  const { User, EventParticipant } = getExternalModels();
  await User.updateOne({ _id: userId }, { $inc: { deckVersion: 1 } }).catch(() => {});
  await bumpRedisKey(userVersionKey(userId), redis);

  let targetEventIds = eventIds;
  if (!targetEventIds || targetEventIds.length === 0) {
    const participations = await EventParticipant.find({ userId })
      .select('eventId')
      .lean()
      .catch(() => []);
    targetEventIds = participations.map((p) => p.eventId);
  }

  for (const eid of targetEventIds) {
    await bumpRedisKey(eventVersionKey(eid), redis);
  }
  return { invalidatedEvents: targetEventIds.map(String) };
}

export async function invalidateOnBlockOrBan(
  { userId, targetUserId = null, eventIds = [] },
  redis = getRedisClient()
) {
  if (userId) await bumpRedisKey(userVersionKey(userId), redis);
  if (targetUserId) await bumpRedisKey(userVersionKey(targetUserId), redis);
  for (const eid of eventIds) {
    await bumpRedisKey(eventVersionKey(eid), redis);
  }
  return { ok: true };
}

export async function invalidateOnTeamMembershipChange(
  { eventId, userIds = [] },
  redis = getRedisClient()
) {
  if (eventId) await bumpRedisKey(eventVersionKey(eventId), redis);
  for (const uid of userIds) {
    await bumpRedisKey(userVersionKey(uid), redis);
  }
  return { ok: true };
}

/**
 * Cache-aside recommendation deck retrieval:
 * - Reads cached top-50 deck from Upstash Redis (600s TTL)
 * - Revalidates cached items against live blocks, bans, swipes, full teams, and deadlines
 * - Falls back cleanly to MongoDB if Redis is unconfigured or errors
 */
export async function getCachedDeck(
  eventId,
  viewerId,
  query = {},
  { redis = getRedisClient(), now = new Date(), recordImpressions = false } = {}
) {
  const { cursor = null, limit = 20, ...filters } = query;

  if (redis) {
    try {
      const deckVersion = await getDeckVersion(eventId, viewerId, redis);
      const cacheKey = buildDeckCacheKey({
        eventId,
        userId: viewerId,
        filters,
        deckVersion,
      });

      const cachedRaw = await redis.get(cacheKey);
      if (cachedRaw) {
        const parsedDeck = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
        const revalidatedDeck = await revalidateDeckItems(eventId, viewerId, parsedDeck, {
          now,
          throwOnDeadline: true,
        });

        // Refresh cache payload if stale entries were pruned during revalidation
        if (revalidatedDeck.length !== parsedDeck.length) {
          await redis
            .set(cacheKey, JSON.stringify(revalidatedDeck), { ex: DECK_CACHE_TTL_SECONDS })
            .catch(() => {});
        }

        const page = paginateRankedDeck(revalidatedDeck, cursor, limit);
        return {
          ...page,
          cacheStatus: 'HIT',
          cacheKey,
        };
      }

      // Cache miss -> generate from MongoDB and store for 600 seconds
      const { rankedDeck } = await generateRankedDeck(eventId, viewerId, filters, {
        now,
        recordImpressions,
      });

      await redis
        .set(cacheKey, JSON.stringify(rankedDeck), { ex: DECK_CACHE_TTL_SECONDS })
        .catch(() => {});

      const page = paginateRankedDeck(rankedDeck, cursor, limit);
      return {
        ...page,
        cacheStatus: 'MISS',
        cacheKey,
      };
    } catch (err) {
      // Re-throw domain/validation errors (deadline passed, user banned, not found, etc.)
      if (err?.name === 'MatchingError') {
        throw err;
      }
      // Otherwise fall through to controlled DB fallback
    }
  }

  const { rankedDeck } = await generateRankedDeck(eventId, viewerId, filters, {
    now,
    recordImpressions,
  });
  const page = paginateRankedDeck(rankedDeck, cursor, limit);
  return {
    ...page,
    cacheStatus: 'FALLBACK',
    cacheKey: null,
  };
}
