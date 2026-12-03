import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetRealtimeHooks, registerRealtimeHooks } from '../../src/modules/matching/matching.events.js';
import { Swipe } from '../../src/modules/matching/models/Swipe.js';
import { getExternalModels } from '../../src/modules/matching/models/externalModels.js';
import { setRedisClient } from '../../src/modules/matching/redis.client.js';
import { recordSwipe, undoLastPass } from '../../src/modules/matching/swipe.service.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from '../helpers/mongoTestEnv.js';

describe('Phase 4 & 5 — Swipe, Cooldown, Undo, and REST Endpoints', () => {
  let app;

  beforeAll(async () => {
    await startTestMongo();
    app = createApp();
  }, 60000);

  beforeEach(async () => {
    await clearTestMongo();
    setRedisClient(null);
    resetRealtimeHooks();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('handles LIKE, PASS with 7-day cooldown, undo last PASS, and undo daily quota', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const event = await Event.create({ title: 'Swipe Hack' });
    const [aman, sara, rohan] = await User.create([
      { name: 'Aman', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'Sara', roles: ['BACKEND'], needs: ['FRONTEND'] },
      { name: 'Rohan', roles: ['DESIGN'], needs: ['FRONTEND'] },
    ]);
    await EventParticipant.create(
      [aman, sara, rohan].map((u) => ({ eventId: event._id, userId: u._id }))
    );

    const passRes = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(aman._id))
      .send({ targetType: 'USER', targetId: String(sara._id), action: 'PASS' });

    expect(passRes.status).toBe(201);
    expect(passRes.body.data.matched).toBe(false);

    // Cannot LIKE while active 7-day PASS cooldown is in place
    const blockedLike = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(aman._id))
      .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' });
    expect(blockedLike.status).toBe(409);
    expect(blockedLike.body.error.code).toBe('PASS_COOLDOWN_ACTIVE');

    // Undo last PASS succeeds and removes PASS record
    const undoRes = await request(app)
      .post('/api/v1/swipes/undo')
      .set('x-user-id', String(aman._id))
      .send({ eventId: String(event._id) });
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.data.undone).toBe(true);
    expect(undoRes.body.data.targetId).toBe(String(sara._id));

    // After undo, Aman can LIKE Sara
    const likeAfterUndo = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(aman._id))
      .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' });
    expect(likeAfterUndo.status).toBe(201);

    // Second PASS + second undo on the same day must be rejected (1 PASS undo/day)
    await recordSwipe({
      eventId: event._id,
      fromUser: aman._id,
      targetType: 'USER',
      targetId: rohan._id,
      action: 'PASS',
    });
    await expect(undoLastPass(aman._id, { eventId: event._id })).rejects.toMatchObject({
      code: 'DAILY_UNDO_LIMIT_REACHED',
      statusCode: 429,
    });
  });

  it('allows re-swiping after the 7-day PASS cooldown expires', async () => {
    const { User, Event } = getExternalModels();
    const event = await Event.create({ title: 'Cooldown Hack' });
    const [aman, sara] = await User.create([
      { name: 'Aman', roles: ['FRONTEND'] },
      { name: 'Sara', roles: ['BACKEND'] },
    ]);

    const day1 = new Date('2026-12-01T10:00:00Z');
    await recordSwipe(
      { eventId: event._id, fromUser: aman._id, targetType: 'USER', targetId: sara._id, action: 'PASS' },
      { now: day1 }
    );

    const day8 = new Date('2026-12-09T10:00:00Z');
    const res = await recordSwipe(
      { eventId: event._id, fromUser: aman._id, targetType: 'USER', targetId: sara._id, action: 'LIKE' },
      { now: day8 }
    );
    expect(res.action).toBe('LIKE');
    expect(res.idempotent).toBe(false);
  });

  it('treats duplicate swipe requests idempotently without burning quota or duplicating matches', async () => {
    const { User, Event } = getExternalModels();
    const event = await Event.create({ title: 'Idempotency Hack' });
    const [aman, sara] = await User.create([
      { name: 'Aman', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'Sara', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);

    let matchEventCount = 0;
    registerRealtimeHooks({
      onMatchNew: async () => {
        matchEventCount += 1;
      },
    });

    await recordSwipe({
      eventId: event._id,
      fromUser: sara._id,
      targetType: 'USER',
      targetId: aman._id,
      action: 'LIKE',
    });

    const first = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(aman._id))
      .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' });

    const duplicate = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(aman._id))
      .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' });

    expect(first.status).toBe(201);
    expect(first.body.data.matched).toBe(true);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.idempotent).toBe(true);
    expect(duplicate.body.data.matchId).toBe(first.body.data.matchId);
    expect(duplicate.body.data.quota.swipes.used).toBe(1);
    expect(matchEventCount).toBe(1);
    expect(await Swipe.countDocuments({ eventId: event._id })).toBe(2);
  });

  it('supports TEAM targetType swipes and GET /matches & GET /matches/:id endpoints', async () => {
    const { User, Event, Team } = getExternalModels();
    const event = await Event.create({ title: 'Team Match Hack' });
    const [builder, captain] = await User.create([
      { name: 'Builder', roles: ['FRONTEND'], needs: ['BACKEND'], interests: ['AI'] },
      { name: 'Captain', roles: ['BACKEND'], needs: ['FRONTEND'], interests: ['AI'] },
    ]);

    const team = await Team.create({
      eventId: event._id,
      name: 'Alpha Squad',
      captainId: captain._id,
      members: [captain._id],
      openRoles: ['FRONTEND'],
      filledRoles: ['BACKEND'],
      maxSize: 4,
    });

    // Captain likes builder, then builder likes team card
    await recordSwipe({
      eventId: event._id,
      fromUser: captain._id,
      targetType: 'USER',
      targetId: builder._id,
      action: 'LIKE',
    });

    const teamSwipe = await request(app)
      .post(`/api/v1/events/${event._id}/swipes`)
      .set('x-user-id', String(builder._id))
      .send({ targetType: 'TEAM', targetId: String(team._id), action: 'LIKE' });

    expect(teamSwipe.status).toBe(201);
    expect(teamSwipe.body.data.matched).toBe(true);
    const matchId = teamSwipe.body.data.matchId;

    registerRealtimeHooks({
      getUnreadCounts: async (_uid, matchIds) => ({ [matchIds[0]]: 3 }),
    });

    const listRes = await request(app)
      .get('/api/v1/matches')
      .set('x-user-id', String(builder._id));
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.matches).toHaveLength(1);
    expect(listRes.body.data.matches[0].unreadCount).toBe(3);
    expect(listRes.body.data.matches[0].team.name).toBe('Alpha Squad');

    const detailRes = await request(app)
      .get(`/api/v1/matches/${matchId}`)
      .set('x-user-id', String(builder._id));
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.match._id).toBe(matchId);
  });

  it('rejects swipes on blocked users and after event deadline', async () => {
    const { User, Event, Block } = getExternalModels();
    const openEvent = await Event.create({ title: 'Open Hack' });
    const expiredEvent = await Event.create({
      title: 'Expired Hack',
      teamFormationDeadline: new Date(Date.now() - 1000),
    });
    const [u1, u2] = await User.create([
      { name: 'U1', roles: ['FRONTEND'] },
      { name: 'U2', roles: ['BACKEND'] },
    ]);
    await Block.create({ blockerId: u2._id, blockedId: u1._id });

    const blockedRes = await request(app)
      .post(`/api/v1/events/${openEvent._id}/swipes`)
      .set('x-user-id', String(u1._id))
      .send({ targetType: 'USER', targetId: String(u2._id), action: 'LIKE' });
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('USER_BLOCKED');

    const deadlineRes = await request(app)
      .post(`/api/v1/events/${expiredEvent._id}/swipes`)
      .set('x-user-id', String(u1._id))
      .send({ targetType: 'USER', targetId: String(u2._id), action: 'LIKE' });
    expect(deadlineRes.status).toBe(403);
    expect(deadlineRes.body.error.code).toBe('EVENT_DEADLINE_PASSED');
  });

  it('returns per-event matching stats and quota via GET /events/:id/matching/stats', async () => {
    const { User, Event } = getExternalModels();
    const event = await Event.create({ title: 'Stats Hack' });
    const [aman, sara, rohan] = await User.create([
      { name: 'Aman', roles: ['FRONTEND'] },
      { name: 'Sara', roles: ['BACKEND'] },
      { name: 'Rohan', roles: ['DESIGN'] },
    ]);

    await recordSwipe({
      eventId: event._id,
      fromUser: sara._id,
      targetType: 'USER',
      targetId: aman._id,
      action: 'LIKE',
    });
    await recordSwipe({
      eventId: event._id,
      fromUser: aman._id,
      targetType: 'USER',
      targetId: sara._id,
      action: 'LIKE',
    });
    await recordSwipe({
      eventId: event._id,
      fromUser: aman._id,
      targetType: 'USER',
      targetId: rohan._id,
      action: 'PASS',
    });

    const statsRes = await request(app)
      .get(`/api/v1/events/${event._id}/matching/stats`)
      .set('x-user-id', String(aman._id));

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data).toMatchObject({
      eventId: String(event._id),
      likesSent: 1,
      passesSent: 1,
      activePassCooldowns: 1,
      matchesCount: 1,
    });
    expect(statsRes.body.data.quota.swipes.used).toBe(2);
  });
});
