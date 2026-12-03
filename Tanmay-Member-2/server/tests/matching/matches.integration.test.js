import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { reconcileMatches } from '../../src/modules/matching/match.service.js';
import { seedMatchingDemoData } from '../../src/modules/matching/seedDemo.js';
import {
  matchingEventBus,
  registerRealtimeHooks,
  resetRealtimeHooks,
} from '../../src/modules/matching/matching.events.js';
import { Match } from '../../src/modules/matching/models/Match.js';
import { Swipe } from '../../src/modules/matching/models/Swipe.js';
import { getExternalModels } from '../../src/modules/matching/models/externalModels.js';
import { setRedisClient } from '../../src/modules/matching/redis.client.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from '../helpers/mongoTestEnv.js';

describe('Phase 4 & 7 — Simultaneous Mutual LIKE Concurrency Integration Test', () => {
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

  it('produces exactly 2 swipes, 1 match, 1 match:new event, and 1 chat conversation under simultaneous mutual LIKEs', async () => {
    const { User, Event, EventParticipant } = getExternalModels();

    const event = await Event.create({ title: 'Concurrency Hack' });
    const [aman, sara] = await User.create([
      {
        name: 'Aman',
        roles: ['FRONTEND'],
        needs: ['BACKEND', 'DESIGN'],
        interests: ['AI', 'WEB'],
        availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
        experienceLevel: 3,
        college: 'NIT Trichy',
        city: 'Trichy',
      },
      {
        name: 'Sara',
        roles: ['BACKEND'],
        needs: ['FRONTEND'],
        interests: ['AI', 'FINTECH'],
        availability: ['FRI_NIGHT', 'SAT_EVENING', 'SUN_MORNING'],
        experienceLevel: 4,
        college: 'NIT Trichy',
        city: 'Trichy',
      },
    ]);

    await EventParticipant.create([
      { eventId: event._id, userId: aman._id },
      { eventId: event._id, userId: sara._id },
    ]);

    const matchNewEvents = [];
    const createdChats = [];
    const busEvents = [];

    const busListener = (payload) => busEvents.push(payload);
    matchingEventBus.on('match:new', busListener);

    registerRealtimeHooks({
      createChatConversation: async ({ matchId, chatConversationId, users }) => {
        createdChats.push({ matchId, chatConversationId, users });
        return { conversationId: chatConversationId };
      },
      onMatchNew: async (payload) => {
        matchNewEvents.push(payload);
      },
    });

    try {
      // Fire simultaneous mutual LIKEs in parallel
      const [resAman, resSara] = await Promise.all([
        request(app)
          .post(`/api/v1/events/${event._id}/swipes`)
          .set('x-user-id', String(aman._id))
          .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' }),
        request(app)
          .post(`/api/v1/events/${event._id}/swipes`)
          .set('x-user-id', String(sara._id))
          .send({ targetType: 'USER', targetId: String(aman._id), action: 'LIKE' }),
      ]);

      expect(resAman.status).toBe(201);
      expect(resSara.status).toBe(201);

      // Verify DB invariants
      const swipes = await Swipe.find({ eventId: event._id }).lean();
      const matches = await Match.find({ eventId: event._id }).lean();

      expect(swipes).toHaveLength(2);
      expect(matches).toHaveLength(1);
      expect(matches[0].compatibilityScore).toBe(64);
      expect(matches[0].notificationDispatched).toBe(true);

      // Exactly one logical match-created event and one logical chat conversation
      expect(matchNewEvents).toHaveLength(1);
      expect(busEvents).toHaveLength(1);
      expect(createdChats).toHaveLength(1);
      expect(matchNewEvents[0].matchId).toBe(String(matches[0]._id));
      expect(createdChats[0].matchId).toBe(String(matches[0]._id));

      // At least the second-finishing request (or both if both saw reverse LIKE) must return matched: true with the same matchId
      const matchedResponses = [resAman.body.data, resSara.body.data].filter((d) => d.matched);
      expect(matchedResponses.length).toBeGreaterThanOrEqual(1);
      for (const mr of matchedResponses) {
        expect(mr.matchId).toBe(String(matches[0]._id));
      }
    } finally {
      matchingEventBus.off('match:new', busListener);
    }
  });

  it('reconciles missed mutual matches or undispatched notifications safely', async () => {
    const { User, Event } = getExternalModels();
    const event = await Event.create({ title: 'Reconcile Hack' });
    const [u1, u2] = await User.create([
      { name: 'U1', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'U2', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);

    // Simulate partial failure: both swipes persisted, but match creation did not complete
    await Swipe.create([
      { eventId: event._id, fromUser: u1._id, targetType: 'USER', targetId: u2._id, action: 'LIKE' },
      { eventId: event._id, fromUser: u2._id, targetType: 'USER', targetId: u1._id, action: 'LIKE' },
    ]);

    let dispatched = 0;
    registerRealtimeHooks({
      onMatchNew: async () => {
        dispatched += 1;
      },
    });

    const firstPass = await reconcileMatches(event._id);
    const secondPass = await reconcileMatches(event._id);

    expect(firstPass.reconciledCount).toBe(1);
    expect(secondPass.reconciledCount).toBe(0);
    expect(dispatched).toBe(1);
    expect(await Match.countDocuments({ eventId: event._id })).toBe(1);
  });

  it('handles simultaneous identical duplicate LIKE requests from the same user idempotently', async () => {
    const { User, Event } = getExternalModels();
    const event = await Event.create({ title: 'Dup Race Hack' });
    const [aman, sara] = await User.create([
      { name: 'Aman', roles: ['FRONTEND'], needs: ['BACKEND'] },
      { name: 'Sara', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/events/${event._id}/swipes`)
        .set('x-user-id', String(aman._id))
        .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' }),
      request(app)
        .post(`/api/v1/events/${event._id}/swipes`)
        .set('x-user-id', String(aman._id))
        .send({ targetType: 'USER', targetId: String(sara._id), action: 'LIKE' }),
    ]);

    expect([200, 201]).toContain(r1.status);
    expect([200, 201]).toContain(r2.status);
    expect(await Swipe.countDocuments({ eventId: event._id, fromUser: aman._id })).toBe(1);
  });

  it('serves paginated ranked deck via GET /api/v1/events/:id/deck and reflects swipes immediately', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const event = await Event.create({ title: 'Deck Endpoint Hack' });
    const [aman, sara, rohan] = await User.create([
      {
        name: 'Aman',
        roles: ['FRONTEND'],
        needs: ['BACKEND', 'DESIGN'],
        interests: ['AI', 'WEB'],
        availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
        experienceLevel: 3,
        college: 'NIT Trichy',
        city: 'Trichy',
      },
      {
        name: 'Sara',
        roles: ['BACKEND'],
        needs: ['FRONTEND'],
        interests: ['AI', 'FINTECH'],
        availability: ['FRI_NIGHT', 'SAT_EVENING', 'SUN_MORNING'],
        experienceLevel: 4,
        college: 'NIT Trichy',
        city: 'Trichy',
      },
      {
        name: 'Rohan',
        roles: ['DESIGN'],
        needs: ['ML'],
        interests: ['GAMING'],
        availability: ['FRI_NIGHT'],
        experienceLevel: 1,
        college: 'Other College',
        city: 'Pune',
      },
    ]);

    await EventParticipant.create(
      [aman, sara, rohan].map((u) => ({ eventId: event._id, userId: u._id }))
    );

    const deckRes = await request(app)
      .get(`/api/v1/events/${event._id}/deck?limit=1&targetType=USER`)
      .set('x-user-id', String(aman._id));

    expect(deckRes.status).toBe(200);
    expect(deckRes.body.data.items).toHaveLength(1);
    expect(deckRes.body.data.items[0].profile.name).toBe('Sara');
    expect(deckRes.body.data.items[0].compatibilityScore).toBe(64);
    expect(deckRes.body.data.hasMore).toBe(true);
    expect(deckRes.body.data.nextCursor).toBeTruthy();

    const page2Res = await request(app)
      .get(
        `/api/v1/events/${event._id}/deck?limit=1&targetType=USER&cursor=${deckRes.body.data.nextCursor}`
      )
      .set('x-user-id', String(aman._id));

    expect(page2Res.status).toBe(200);
    expect(page2Res.body.data.items).toHaveLength(1);
    expect(page2Res.body.data.items[0].profile.name).toBe('Rohan');
    expect(page2Res.body.data.hasMore).toBe(false);
  });

  it('seeds demo event, Aman, Sara, and Neural Ninjas idempotently via seedMatchingDemoData()', async () => {
    const first = await seedMatchingDemoData();
    const second = await seedMatchingDemoData();

    expect(first.eventId).toBe(second.eventId);
    expect(first.users['aman@teamup.dev']).toBe(second.users['aman@teamup.dev']);

    const deckRes = await request(app)
      .get(`/api/v1/events/${first.eventId}/deck?targetType=USER`)
      .set('x-user-id', first.users['aman@teamup.dev']);

    expect(deckRes.status).toBe(200);
    const saraCard = deckRes.body.data.items.find(
      (i) => i.targetId === first.users['sara@teamup.dev']
    );
    expect(saraCard).toBeDefined();
    expect(saraCard.compatibilityScore).toBe(64);
  });
});
