import { describe, expect, it } from 'vitest';
import { buildDeckCacheKey, createDeckCache } from '../../src/modules/matching/deck.cache.js';
import { createCacheClient } from '../../src/config/redis.js';
import { sanitizeNoSql } from '../../src/middleware/validate.js';
import { buildRoleAffinity, rerankCandidates } from '../../src/modules/matching/rerank.js';
import { scorePair, scoreTeam } from '../../src/modules/matching/score.js';
import { computeCompleteness } from '../../src/modules/profiles/profile.service.js';

describe('Compatibility scoring engine (PS 10)', () => {
  it('computes the exact Aman -> Sara example score of 64', () => {
    const aman = {
      roles: ['FRONTEND'],
      needs: ['BACKEND', 'DESIGN'],
      interests: ['AI', 'EdTech'],
      availability: ['WEEKDAY_EVE', 'WEEKEND_DAY'],
      experienceLevel: 2,
      college: 'GLA University',
      city: 'Mathura',
    };
    const sara = {
      roles: ['BACKEND'],
      needs: ['FRONTEND'],
      interests: ['AI', 'HealthTech'],
      availability: ['WEEKDAY_EVE'],
      experienceLevel: 3,
      college: 'GLA University',
      city: 'Mathura',
    };

    const result = scorePair(aman, sara);
    expect(result.parts).toEqual({
      complementarity: 30,
      interests: 6.7,
      availability: 10,
      experience: 7.5,
      proximity: 10,
    });
    expect(result.total).toBe(64);
    expect(result.reasons.some((r) => r.includes('BACKEND'))).toBe(true);
    expect(result.reasons.some((r) => r.includes('FRONTEND'))).toBe(true);
  });

  it('scores open team cards based on openRoles coverage and captain compatibility', () => {
    const team = { openRoles: ['DESIGN', 'ML'] };
    const captain = {
      interests: ['AI', 'EdTech'],
      availability: ['WEEKDAY_EVE', 'WEEKEND_DAY'],
      experienceLevel: 2,
      college: 'GLA University',
      city: 'Mathura',
    };
    const designer = {
      roles: ['DESIGN'],
      interests: ['AI', 'EdTech'],
      availability: ['WEEKDAY_EVE', 'WEEKEND_DAY'],
      experienceLevel: 2,
      college: 'GLA University',
      city: 'Mathura',
    };
    const result = scoreTeam(team, captain, designer);
    // 40*0.5 + 20*1 + 20*1 + 10*1 + 10*1 = 80
    expect(result.total).toBe(80);
    expect(result.reasons[0]).toContain('DESIGN');
  });

  it('reranks using impression penalty, activity boost, and role feedback learning', () => {
    const affinity = buildRoleAffinity([['DESIGN'], ['DESIGN'], ['BACKEND']]);
    expect(affinity.get('DESIGN')).toBeGreaterThan(0);

    const candidates = [
      { id: 'u1', roles: ['FRONTEND'], lastActiveAt: new Date(0), scoreResult: { rawTotal: 70, total: 70, parts: {}, reasons: [], noAvailabilityOverlap: false } },
      { id: 'u2', roles: ['DESIGN'], lastActiveAt: new Date(), scoreResult: { rawTotal: 68, total: 68, parts: {}, reasons: [], noAvailabilityOverlap: false } },
    ];
    const ranked = rerankCandidates(candidates, {
      impressions: new Map([['u1', 5]]),
      roleAffinity: affinity,
    });
    expect(ranked[0].id).toBe('u2');
  });
});

describe('Profile completeness, cache, and sanitization', () => {
  it('computes profile completeness thresholds accurately', () => {
    expect(computeCompleteness({ headline: '', roles: [], skills: [] })).toBe(10);
    expect(computeCompleteness({
      headline: 'Fullstack React + Node builder',
      roles: ['FULLSTACK'],
      skills: [{ name: 'React', level: 4 }, { name: 'Node.js', level: 4 }],
      availability: ['WEEKDAY_EVE'],
      interests: ['AI'],
      college: 'GLA',
      wantToBuild: 'An AI project',
    })).toBe(100);
  });

  it('uses in-memory TTL cache fallback when Redis env vars are absent', async () => {
    const cache = createCacheClient();
    await cache.set('k1', { ok: true }, 60);
    expect(JSON.parse(await cache.get('k1'))).toEqual({ ok: true });
    await cache.del('k1');
    expect(await cache.get('k1')).toBeNull();
  });

  it('separates cooldown filters and invalidates every deck variant', async () => {
    const cache = createDeckCache(createCacheClient());
    const p = { eventId: 'event', userId: 'user', profileVersion: 2, revision: 5, filters: { role: 'ML' } };
    const cooldown = { ...p, filters: { ...p.filters, includeCooldown: true } };
    expect(buildDeckCacheKey(p)).not.toBe(buildDeckCacheKey(cooldown));
    await cache.set(p, [{ id: 'a' }]);
    await cache.set(cooldown, [{ id: 'b' }]);
    expect(await cache.get(p)).toEqual([{ id: 'a' }]);
    await cache.invalidate({ eventId: 'event', userId: 'user' });
    expect(await cache.get(p)).toBeNull();
    expect(await cache.get(cooldown)).toBeNull();
  });

  it('strips MongoDB operator keys from request inputs', () => {
    const cleaned = sanitizeNoSql({ email: 'a@b.com', $ne: 'hack', nested: { 'a.b': 1, ok: 2 } });
    expect(cleaned).toEqual({ email: 'a@b.com', nested: { ok: 2 } });
  });
});
