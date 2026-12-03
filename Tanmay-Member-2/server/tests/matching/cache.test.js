import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DECK_CACHE_TTL_SECONDS,
  buildDeckCacheKey,
  getCachedDeck,
  invalidateOnBlockOrBan,
  invalidateOnEventChange,
  invalidateOnProfileChange,
  invalidateOnSwipe,
  invalidateOnTeamMembershipChange,
} from '../../src/modules/matching/cache.service.js';
import { getExternalModels } from '../../src/modules/matching/models/externalModels.js';
import {
  DAILY_SWIPE_LIMIT,
  DAILY_UNDO_LIMIT,
  consumeDailySwipeQuota,
  consumeDailyUndoQuota,
  getQuotaStatus,
} from '../../src/modules/matching/quota.service.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from '../helpers/mongoTestEnv.js';

function createMockRedis() {
  const store = new Map();
  const ttls = new Map();

  return {
    store,
    ttls,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async mget(...keys) {
      return keys.map((k) => (store.has(k) ? store.get(k) : null));
    },
    async set(key, value, opts = {}) {
      store.set(key, value);
      if (opts?.ex) ttls.set(key, opts.ex);
      return 'OK';
    },
    async incr(key) {
      const next = (Number(store.get(key)) || 0) + 1;
      store.set(key, next);
      return next;
    },
    async decr(key) {
      const next = (Number(store.get(key)) || 0) - 1;
      store.set(key, next);
      return next;
    },
    async expire(key, seconds) {
      ttls.set(key, seconds);
      return 1;
    },
  };
}

describe('Phase 3 — Upstash Redis Cache, Revalidation, Fallback & Quotas', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('builds deterministic cache keys containing eventId, userId, filters, and version', () => {
    const k1 = buildDeckCacheKey({
      eventId: 'evt1',
      userId: 'usr1',
      filters: { roles: ['BACKEND', 'FRONTEND'], targetType: 'user' },
      deckVersion: '2:3',
    });
    const k2 = buildDeckCacheKey({
      eventId: 'evt1',
      userId: 'usr1',
      filters: { targetType: 'USER', roles: 'frontend, backend' },
      deckVersion: '2:3',
    });
    const k3 = buildDeckCacheKey({
      eventId: 'evt1',
      userId: 'usr1',
      filters: { targetType: 'USER', roles: ['ML'] },
      deckVersion: '2:3',
    });

    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).toContain('teamup:deck:evt1:usr1:v2:3:');
  });

  it('performs cache-aside MISS -> HIT with 600s TTL and revalidates newly blocked users', async () => {
    const { User, Event, EventParticipant, Block } = getExternalModels();
    const redis = createMockRedis();

    const event = await Event.create({ title: 'Cache Hack' });
    const [viewer, candA, candB] = await User.create([
      { name: 'Viewer', roles: ['FRONTEND'], needs: ['BACKEND'], availability: ['SAT'] },
      { name: 'CandA', roles: ['BACKEND'], needs: ['FRONTEND'], availability: ['SAT'] },
      { name: 'CandB', roles: ['BACKEND'], needs: ['FRONTEND'], availability: ['SAT'] },
    ]);

    await EventParticipant.create(
      [viewer, candA, candB].map((u) => ({ eventId: event._id, userId: u._id }))
    );

    const first = await getCachedDeck(
      event._id,
      viewer._id,
      { targetType: 'USER', roles: ['BACKEND'] },
      { redis }
    );
    expect(first.cacheStatus).toBe('MISS');
    expect(first.items).toHaveLength(2);
    expect(redis.ttls.get(first.cacheKey)).toBe(DECK_CACHE_TTL_SECONDS);

    // Block candA directly in DB (even before cache invalidation runs) -> revalidation must strip candA!
    await Block.create({ blockerId: viewer._id, blockedId: candA._id });

    const second = await getCachedDeck(
      event._id,
      viewer._id,
      { targetType: 'USER', roles: ['BACKEND'] },
      { redis }
    );
    expect(second.cacheStatus).toBe('HIT');
    expect(second.items.map((i) => i.targetId)).toEqual([String(candB._id)]);
  });

  it('invalidates cached decks on swipe, profile change, event change, block, and team membership change', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const redis = createMockRedis();

    const event = await Event.create({ title: 'Invalidation Hack' });
    const [viewer, cand] = await User.create([
      { name: 'Viewer', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'Cand', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);
    await EventParticipant.create([
      { eventId: event._id, userId: viewer._id },
      { eventId: event._id, userId: cand._id },
    ]);

    const r1 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r1.cacheStatus).toBe('MISS');

    await invalidateOnSwipe({ eventId: event._id, userId: viewer._id }, redis);
    const r2 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r2.cacheStatus).toBe('MISS');
    expect(r2.cacheKey).not.toBe(r1.cacheKey);

    await invalidateOnProfileChange(cand._id, [event._id], redis);
    const r3 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r3.cacheStatus).toBe('MISS');

    await invalidateOnEventChange(event._id, redis);
    const r4 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r4.cacheStatus).toBe('MISS');

    await invalidateOnBlockOrBan({ userId: viewer._id, targetUserId: cand._id, eventIds: [event._id] }, redis);
    const r5 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r5.cacheStatus).toBe('MISS');

    await invalidateOnTeamMembershipChange({ eventId: event._id, userIds: [viewer._id] }, redis);
    const r6 = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis });
    expect(r6.cacheStatus).toBe('MISS');
  });

  it('falls back cleanly to MongoDB when Redis throws an error', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const brokenRedis = {
      async mget() {
        throw new Error('Redis timeout');
      },
      async get() {
        throw new Error('Redis timeout');
      },
      async set() {
        throw new Error('Redis timeout');
      },
    };

    const event = await Event.create({ title: 'Fallback Hack' });
    const [viewer, cand] = await User.create([
      { name: 'Viewer', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'Cand', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);
    await EventParticipant.create([
      { eventId: event._id, userId: viewer._id },
      { eventId: event._id, userId: cand._id },
    ]);

    const res = await getCachedDeck(event._id, viewer._id, { targetType: 'USER' }, { redis: brokenRedis });
    expect(res.cacheStatus).toBe('FALLBACK');
    expect(res.items).toHaveLength(1);
  });

  it('enforces daily swipe quota (100/day) and undo quota (1 PASS/day) in both Redis and DB fallback', async () => {
    const redis = createMockRedis();
    const userRedis = new mongoose.Types.ObjectId();
    const userDb = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-03T10:00:00Z');

    // Redis-backed quota: 100 allowed, 101st throws 429
    for (let i = 0; i < DAILY_SWIPE_LIMIT; i += 1) {
      await consumeDailySwipeQuota(userRedis, { redis, now });
    }
    await expect(consumeDailySwipeQuota(userRedis, { redis, now })).rejects.toMatchObject({
      code: 'DAILY_SWIPE_LIMIT_REACHED',
      statusCode: 429,
    });

    // Undo quota: 1 allowed, 2nd throws 429
    await consumeDailyUndoQuota(userRedis, { redis, now });
    await expect(consumeDailyUndoQuota(userRedis, { redis, now })).rejects.toMatchObject({
      code: 'DAILY_UNDO_LIMIT_REACHED',
      statusCode: 429,
    });

    const status = await getQuotaStatus(userRedis, { redis, now });
    expect(status.swipes.used).toBe(DAILY_SWIPE_LIMIT);
    expect(status.swipes.remaining).toBe(0);
    expect(status.undos.used).toBe(DAILY_UNDO_LIMIT);
    expect(status.undos.remaining).toBe(0);

    // DB fallback (redis = null)
    for (let i = 0; i < DAILY_SWIPE_LIMIT; i += 1) {
      await consumeDailySwipeQuota(userDb, { redis: null, now });
    }
    await expect(consumeDailySwipeQuota(userDb, { redis: null, now })).rejects.toMatchObject({
      code: 'DAILY_SWIPE_LIMIT_REACHED',
      statusCode: 429,
    });
    await consumeDailyUndoQuota(userDb, { redis: null, now });
    await expect(consumeDailyUndoQuota(userDb, { redis: null, now })).rejects.toMatchObject({
      code: 'DAILY_UNDO_LIMIT_REACHED',
      statusCode: 429,
    });
  });
});
