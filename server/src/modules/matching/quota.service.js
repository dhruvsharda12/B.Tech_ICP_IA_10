import mongoose from 'mongoose';
import { MatchingError } from './errors.js';
import { SwipeQuota } from './models/SwipeQuota.js';
import { getRedisClient } from './redis.client.js';

export const DAILY_SWIPE_LIMIT = 100;
export const DAILY_UNDO_LIMIT = 1;

export function getUtcDateKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function secondsUntilUtcMidnight(now = new Date()) {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(60, Math.ceil((nextMidnight - now.getTime()) / 1000));
}

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  return new mongoose.Types.ObjectId(String(id));
}

async function incrementDbQuotaAtomic(userId, dateKey, field, limit) {
  const userObjId = toObjectId(userId);

  // First try incrementing an existing document below the limit
  const updatedExisting = await SwipeQuota.findOneAndUpdate(
    { userId: userObjId, dateKey, [field]: { $lt: limit } },
    { $inc: { [field]: 1 } },
    { new: true }
  );
  if (updatedExisting) {
    return { allowed: true, count: updatedExisting[field] };
  }

  // Check if document already exists (which means it hit the limit)
  const existing = await SwipeQuota.findOne({ userId: userObjId, dateKey }).lean();
  if (existing) {
    return { allowed: false, count: existing[field] };
  }

  // Otherwise insert a new quota doc, handling concurrent creation via E11000 retry
  try {
    const created = await SwipeQuota.create({
      userId: userObjId,
      dateKey,
      swipeCount: field === 'swipeCount' ? 1 : 0,
      undoCount: field === 'undoCount' ? 1 : 0,
    });
    return { allowed: true, count: created[field] };
  } catch (err) {
    if (err?.code === 11000) {
      const retry = await SwipeQuota.findOneAndUpdate(
        { userId: userObjId, dateKey, [field]: { $lt: limit } },
        { $inc: { [field]: 1 } },
        { new: true }
      );
      if (retry) return { allowed: true, count: retry[field] };
      const after = await SwipeQuota.findOne({ userId: userObjId, dateKey }).lean();
      return { allowed: false, count: after?.[field] ?? limit };
    }
    throw err;
  }
}

async function decrementDbQuota(userId, dateKey, field) {
  await SwipeQuota.updateOne(
    { userId: toObjectId(userId), dateKey, [field]: { $gt: 0 } },
    { $inc: { [field]: -1 } }
  ).catch(() => {});
}

async function consumeQuota({
  userId,
  kind, // 'swipe' | 'undo'
  limit,
  errorCode,
  errorMessage,
  redis = getRedisClient(),
  now = new Date(),
}) {
  const dateKey = getUtcDateKey(now);
  const dbField = kind === 'undo' ? 'undoCount' : 'swipeCount';
  const redisKey = `teamup:quota:${kind}:${String(userId)}:${dateKey}`;

  if (redis) {
    try {
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.expire(redisKey, secondsUntilUtcMidnight(now));
      }
      if (count > limit) {
        await redis.decr(redisKey).catch(() => {});
        throw new MatchingError(errorMessage, 429, errorCode, {
          limit,
          dateKey,
        });
      }

      // Mirror counter to DB best-effort so fallback stays accurate
      await SwipeQuota.updateOne(
        { userId: toObjectId(userId), dateKey },
        { $set: { [dbField]: count } },
        { upsert: true }
      ).catch(() => {});

      return { remaining: Math.max(0, limit - count), used: count, limit, dateKey };
    } catch (err) {
      if (err?.name === 'MatchingError') throw err;
      // Redis error -> fall through to atomic MongoDB quota
    }
  }

  const dbResult = await incrementDbQuotaAtomic(userId, dateKey, dbField, limit);
  if (!dbResult.allowed) {
    throw new MatchingError(errorMessage, 429, errorCode, {
      limit,
      dateKey,
    });
  }

  return {
    remaining: Math.max(0, limit - dbResult.count),
    used: dbResult.count,
    limit,
    dateKey,
  };
}

export async function consumeDailySwipeQuota(userId, options = {}) {
  return consumeQuota({
    userId,
    kind: 'swipe',
    limit: DAILY_SWIPE_LIMIT,
    errorCode: 'DAILY_SWIPE_LIMIT_REACHED',
    errorMessage: `Daily swipe limit of ${DAILY_SWIPE_LIMIT} reached`,
    ...options,
  });
}

export async function refundDailySwipeQuota(userId, { redis = getRedisClient(), now = new Date() } = {}) {
  const dateKey = getUtcDateKey(now);
  const redisKey = `teamup:quota:swipe:${String(userId)}:${dateKey}`;
  if (redis) {
    await redis.decr(redisKey).catch(() => {});
  }
  await decrementDbQuota(userId, dateKey, 'swipeCount');
}

export async function consumeDailyUndoQuota(userId, options = {}) {
  return consumeQuota({
    userId,
    kind: 'undo',
    limit: DAILY_UNDO_LIMIT,
    errorCode: 'DAILY_UNDO_LIMIT_REACHED',
    errorMessage: `Daily undo limit of ${DAILY_UNDO_LIMIT} PASS per day reached`,
    ...options,
  });
}

export async function getQuotaStatus(userId, { redis = getRedisClient(), now = new Date() } = {}) {
  const dateKey = getUtcDateKey(now);
  let swipeUsed = 0;
  let undoUsed = 0;

  if (redis) {
    try {
      const [s, u] = await redis.mget(
        `teamup:quota:swipe:${String(userId)}:${dateKey}`,
        `teamup:quota:undo:${String(userId)}:${dateKey}`
      );
      if (s !== null && s !== undefined) swipeUsed = Number(s) || 0;
      if (u !== null && u !== undefined) undoUsed = Number(u) || 0;
      return {
        dateKey,
        swipes: {
          used: swipeUsed,
          limit: DAILY_SWIPE_LIMIT,
          remaining: Math.max(0, DAILY_SWIPE_LIMIT - swipeUsed),
        },
        undos: {
          used: undoUsed,
          limit: DAILY_UNDO_LIMIT,
          remaining: Math.max(0, DAILY_UNDO_LIMIT - undoUsed),
        },
      };
    } catch {
      // Fallback to DB below
    }
  }

  const doc = await SwipeQuota.findOne({ userId: toObjectId(userId), dateKey }).lean();
  swipeUsed = doc?.swipeCount || 0;
  undoUsed = doc?.undoCount || 0;

  return {
    dateKey,
    swipes: {
      used: swipeUsed,
      limit: DAILY_SWIPE_LIMIT,
      remaining: Math.max(0, DAILY_SWIPE_LIMIT - swipeUsed),
    },
    undos: {
      used: undoUsed,
      limit: DAILY_UNDO_LIMIT,
      remaining: Math.max(0, DAILY_UNDO_LIMIT - undoUsed),
    },
  };
}
