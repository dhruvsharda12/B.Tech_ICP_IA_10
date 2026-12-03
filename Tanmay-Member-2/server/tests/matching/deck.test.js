import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  compareRankedCandidates,
  computeRankScore,
  getDeckFromDatabase,
  paginateRankedDeck,
} from '../../src/modules/matching/deck.service.js';
import { DeckImpression } from '../../src/modules/matching/models/DeckImpression.js';
import { Swipe } from '../../src/modules/matching/models/Swipe.js';
import { getExternalModels } from '../../src/modules/matching/models/externalModels.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from '../helpers/mongoTestEnv.js';

describe('Phase 2 — Candidate Filtering & Deterministic Ranking', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('applies deterministic re-ranking without mutating base compatibility score', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    const score = {
      total: 72,
      parts: {
        complementarity: 30,
        interests: 12,
        availability: 0,
        experience: 10,
        proximity: 10,
      },
      reasons: [],
    };

    const { rankScore, rankAdjustment, rankFactors } = computeRankScore(
      score,
      { lastActiveAt: new Date('2026-12-03T06:00:00Z') },
      { shownCount: 5, now }
    );

    // -8 (zero availability) - 6 (5 > 3 impressions => 2*3) + 3 (active < 24h) = -11
    expect(rankAdjustment).toBe(-11);
    expect(rankFactors).toEqual({
      zeroAvailabilityPenalty: -8,
      impressionPenalty: -6,
      recencyBoost: 3,
      roleAffinityBoost: 0,
    });
    expect(rankScore).toBe(61);
    expect(score.total).toBe(72); // Compatibility score remains untouched
  });

  it('uses deterministic tie-breaking across rankScore, compatibilityScore, recency, and ID', () => {
    const items = [
      { targetId: 'b', rankScore: 70, compatibilityScore: 70, lastActiveAt: new Date('2026-12-01') },
      { targetId: 'a', rankScore: 70, compatibilityScore: 70, lastActiveAt: new Date('2026-12-01') },
      { targetId: 'c', rankScore: 70, compatibilityScore: 75, lastActiveAt: new Date('2026-11-30') },
      { targetId: 'd', rankScore: 80, compatibilityScore: 60, lastActiveAt: new Date('2026-11-01') },
    ];

    const sorted = [...items].sort(compareRankedCandidates).map((x) => x.targetId);
    expect(sorted).toEqual(['d', 'c', 'a', 'b']);
  });

  it('paginates ranked deck using cursors with default 20 per page', () => {
    const mockDeck = Array.from({ length: 45 }, (_, idx) => ({
      targetType: 'USER',
      targetId: `user-${idx + 1}`,
      compatibilityScore: 90 - idx,
    }));

    const page1 = paginateRankedDeck(mockDeck);
    expect(page1.items).toHaveLength(20);
    expect(page1.hasMore).toBe(true);
    expect(page1.totalRanked).toBe(45);

    const page2 = paginateRankedDeck(mockDeck, page1.nextCursor);
    expect(page2.items).toHaveLength(20);
    expect(page2.items[0].targetId).toBe('user-21');

    const page3 = paginateRankedDeck(mockDeck, page2.nextCursor);
    expect(page3.items).toHaveLength(5);
    expect(page3.hasMore).toBe(false);
    expect(page3.nextCursor).toBeNull();
  });

  it('filters out self, blocked (both directions), banned, full-team members, and active cooldowns while allowing expired cooldowns', async () => {
    const { User, Event, EventParticipant, Team, Block } = getExternalModels();

    const event = await Event.create({
      title: 'TeamUp Winter Hack',
      teamFormationDeadline: new Date(Date.now() + 86400000),
      requireCompleteProfile: false,
      maxTeamSize: 2,
    });

    const [
      viewer,
      eligibleUser,
      blockedByViewer,
      blockerOfViewer,
      bannedUser,
      fullTeamUser,
      activeCooldownUser,
      expiredCooldownUser,
      otherEventUser,
    ] = await User.create([
      {
        name: 'Viewer',
        roles: ['FRONTEND'],
        needs: ['BACKEND'],
        interests: ['AI'],
        availability: ['SAT_DAY'],
        experienceLevel: 3,
        college: 'NIT',
        city: 'Trichy',
      },
      {
        name: 'Eligible',
        roles: ['BACKEND'],
        needs: ['FRONTEND'],
        interests: ['AI'],
        availability: ['SAT_DAY'],
        experienceLevel: 3,
        college: 'NIT',
        city: 'Trichy',
      },
      { name: 'BlockedByViewer', roles: ['BACKEND'], needs: ['FRONTEND'], availability: ['SAT_DAY'] },
      { name: 'BlockerOfViewer', roles: ['BACKEND'], needs: ['FRONTEND'], availability: ['SAT_DAY'] },
      { name: 'BannedUser', roles: ['BACKEND'], isBanned: true, status: 'BANNED' },
      { name: 'FullTeamUser', roles: ['BACKEND'], needs: ['FRONTEND'] },
      { name: 'ActiveCooldown', roles: ['BACKEND'], needs: ['FRONTEND'] },
      { name: 'ExpiredCooldown', roles: ['BACKEND'], needs: ['FRONTEND'], availability: ['SAT_DAY'] },
      { name: 'OtherEventUser', roles: ['BACKEND'], needs: ['FRONTEND'] },
    ]);

    const sameEventUsers = [
      viewer,
      eligibleUser,
      blockedByViewer,
      blockerOfViewer,
      bannedUser,
      fullTeamUser,
      activeCooldownUser,
      expiredCooldownUser,
    ];
    await EventParticipant.create(
      sameEventUsers.map((u) => ({ eventId: event._id, userId: u._id, status: 'ACTIVE' }))
    );

    const otherEvent = await Event.create({ title: 'Other Hack' });
    await EventParticipant.create({ eventId: otherEvent._id, userId: otherEventUser._id });

    await Block.create([
      { blockerId: viewer._id, blockedId: blockedByViewer._id },
      { blockerId: blockerOfViewer._id, blockedId: viewer._id },
    ]);

    const extraTeammate = new mongoose.Types.ObjectId();
    await Team.create({
      eventId: event._id,
      name: 'Full Squad',
      captainId: fullTeamUser._id,
      members: [fullTeamUser._id, extraTeammate],
      maxSize: 2,
      isFull: true,
    });

    await Swipe.create([
      {
        eventId: event._id,
        fromUser: viewer._id,
        targetType: 'USER',
        targetId: activeCooldownUser._id,
        action: 'PASS',
        cooldownUntil: new Date(Date.now() + 3 * 86400000),
      },
      {
        eventId: event._id,
        fromUser: viewer._id,
        targetType: 'USER',
        targetId: expiredCooldownUser._id,
        action: 'PASS',
        cooldownUntil: new Date(Date.now() - 1000),
      },
    ]);

    await DeckImpression.create({
      eventId: event._id,
      viewerId: viewer._id,
      targetType: 'USER',
      targetId: expiredCooldownUser._id,
      shownCount: 5,
    });

    const deck = await getDeckFromDatabase(event._id, viewer._id, { targetType: 'USER' });
    const returnedIds = deck.items.map((i) => i.targetId);

    expect(returnedIds).toHaveLength(2);
    expect(returnedIds).toContain(String(eligibleUser._id));
    expect(returnedIds).toContain(String(expiredCooldownUser._id));
    // Eligible should rank ahead of ExpiredCooldown (higher score & no >3 impression penalty)
    expect(returnedIds[0]).toBe(String(eligibleUser._id));
  });

  it('enforces event deadline restrictions', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const viewer = await User.create({ name: 'Viewer', roles: ['FRONTEND'] });
    const event = await Event.create({
      title: 'Expired Hack',
      teamFormationDeadline: new Date(Date.now() - 60000),
    });
    await EventParticipant.create({ eventId: event._id, userId: viewer._id });

    await expect(getDeckFromDatabase(event._id, viewer._id)).rejects.toMatchObject({
      code: 'EVENT_DEADLINE_PASSED',
      statusCode: 403,
    });
  });

  it('applies role, availability, skill, and profile completeness filters', async () => {
    const { User, Event, EventParticipant } = getExternalModels();
    const event = await Event.create({
      title: 'Strict Hack',
      requireCompleteProfile: true,
    });

    const [viewer, matchUser, incompleteUser, wrongRoleUser] = await User.create([
      {
        name: 'Viewer',
        roles: ['FRONTEND'],
        needs: ['BACKEND'],
        interests: ['AI'],
        availability: ['SAT_DAY'],
        profileCompleted: true,
      },
      {
        name: 'Match',
        roles: ['BACKEND'],
        needs: ['FRONTEND'],
        skills: [{ name: 'Node.js', level: 4 }],
        interests: ['AI'],
        availability: ['SAT_DAY'],
        profileCompleted: true,
      },
      {
        name: 'Incomplete',
        roles: ['BACKEND'],
        skills: ['Node.js'],
        interests: [],
        availability: ['SAT_DAY'],
        profileCompleted: false,
      },
      {
        name: 'WrongRole',
        roles: ['DESIGN'],
        skills: ['Figma'],
        interests: ['AI'],
        availability: ['SAT_DAY'],
        profileCompleted: true,
      },
    ]);

    await EventParticipant.create(
      [viewer, matchUser, incompleteUser, wrongRoleUser].map((u) => ({
        eventId: event._id,
        userId: u._id,
      }))
    );

    const deck = await getDeckFromDatabase(event._id, viewer._id, {
      targetType: 'USER',
      roles: ['BACKEND'],
      skills: ['Node.js'],
      availability: ['SAT_DAY'],
    });

    expect(deck.items).toHaveLength(1);
    expect(deck.items[0].targetId).toBe(String(matchUser._id));
  });
});
