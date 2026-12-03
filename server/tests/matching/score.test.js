import { describe, expect, it } from 'vitest';
import {
  calculateAvailability,
  calculateComplementarity,
  calculateExperience,
  calculateJaccard,
  calculateProximity,
  generateReasons,
  scorePair,
  scoreTeam,
} from '../../src/modules/matching/score.js';

describe('Phase 1 — Deterministic Compatibility Scoring Engine', () => {
  it('computes the exact PS Aman/Sara example score of 64 and breakdown', () => {
    const aman = {
      name: 'Aman',
      roles: ['FRONTEND'],
      needs: ['BACKEND', 'DESIGN'],
      interests: ['AI', 'WEB'],
      availability: ['SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'],
      experienceLevel: 3,
      college: 'NIT Trichy',
      city: 'Trichy',
    };

    const sara = {
      name: 'Sara',
      roles: ['BACKEND'],
      needs: ['FRONTEND'],
      interests: ['AI', 'FINTECH'],
      availability: ['FRI_NIGHT', 'SAT_EVENING', 'SUN_MORNING'],
      experienceLevel: 4,
      college: 'NIT Trichy',
      city: 'Trichy',
    };

    const result = scorePair(aman, sara);

    expect(result.total).toBe(64);
    expect(result.parts).toEqual({
      complementarity: 30,
      interests: 6.7,
      availability: 10,
      experience: 7.5,
      proximity: 10,
    });
    expect(result.reasons.slice(0, 3)).toEqual([
      'Covers your BACKEND need',
      'You cover their FRONTEND need',
      'Both interested in AI',
    ]);
  });

  it('handles empty interests safely without NaN', () => {
    expect(calculateJaccard([], [])).toBe(0);
    expect(calculateJaccard(['AI'], [])).toBe(0);

    const res = scorePair(
      { roles: ['FRONTEND'], needs: ['BACKEND'], interests: [], experienceLevel: 3 },
      { roles: ['BACKEND'], needs: ['FRONTEND'], interests: [], experienceLevel: 3 }
    );
    expect(res.parts.interests).toBe(0);
    expect(Number.isNaN(res.total)).toBe(false);
  });

  it('handles empty needs safely without giving unearned complementarity points', () => {
    expect(calculateComplementarity({ roles: ['FRONTEND'], needs: [] }, { roles: ['BACKEND'], needs: [] })).toBe(0);
    expect(calculateComplementarity({ roles: ['FRONTEND'], needs: [] }, { roles: ['BACKEND'], needs: ['FRONTEND'] })).toBe(0.5);

    const res = scorePair(
      { roles: ['FRONTEND'], needs: [], interests: ['AI'], availability: ['SAT'], experienceLevel: 3, college: 'IITD' },
      { roles: ['BACKEND'], needs: [], interests: ['AI'], availability: ['SAT'], experienceLevel: 3, college: 'IITD' }
    );
    expect(res.parts.complementarity).toBe(0);
    expect(res.total).toBe(60); // 0 + 20 + 20 + 10 + 10
  });

  it('returns 0 availability score when there is no overlap or empty slots', () => {
    expect(calculateAvailability(['FRI_NIGHT'], ['SUN_EVENING'])).toBe(0);
    expect(calculateAvailability([], [])).toBe(0);
    expect(
      calculateAvailability(
        [{ day: 'SAT', slot: 'MORNING' }],
        [{ day: 'SAT', slot: 'MORNING' }, { day: 'SUN', slot: 'EVENING' }]
      )
    ).toBe(0.5);
  });

  it('calculates proximity for same college, same city, and different city cases', () => {
    expect(
      calculateProximity(
        { college: 'BITS Pilani', city: 'Pilani' },
        { college: 'bits pilani', city: 'Pilani' }
      )
    ).toBe(1);

    expect(
      calculateProximity(
        { college: 'College A', city: 'Bengaluru' },
        { college: 'College B', city: 'bengaluru' }
      )
    ).toBe(0.6);

    expect(
      calculateProximity(
        { college: 'College A', city: 'Mumbai' },
        { college: 'College B', city: 'Delhi' }
      )
    ).toBe(0.3);

    expect(calculateProximity({}, {})).toBe(0.3);
  });

  it('rewards complementary roles higher than identical roles with mismatched needs', () => {
    const alice = {
      roles: ['FRONTEND'],
      needs: ['BACKEND'],
      interests: ['AI'],
      availability: ['SAT'],
      experienceLevel: 3,
      city: 'Pune',
    };

    const complementaryBob = {
      roles: ['BACKEND'],
      needs: ['FRONTEND'],
      interests: ['AI'],
      availability: ['SAT'],
      experienceLevel: 3,
      city: 'Pune',
    };

    const identicalCharlie = {
      roles: ['FRONTEND'],
      needs: ['BACKEND'],
      interests: ['AI'],
      availability: ['SAT'],
      experienceLevel: 3,
      city: 'Pune',
    };

    const compScore = scorePair(alice, complementaryBob);
    const identScore = scorePair(alice, identicalCharlie);

    expect(compScore.parts.complementarity).toBe(40);
    expect(identScore.parts.complementarity).toBe(0);
    expect(compScore.total).toBeGreaterThan(identScore.total);
  });

  it('handles missing experienceLevel and clamps out-of-range difference safely', () => {
    expect(calculateExperience(undefined, 3)).toBe(0);
    expect(calculateExperience(3, null)).toBe(0);
    expect(calculateExperience(1, 5)).toBe(0);
    expect(calculateExperience(3, 3)).toBe(1);
    expect(calculateExperience(2, 4)).toBe(0.5);
  });

  it('scores a team card against a builder via scoreTeam()', () => {
    const team = {
      name: 'Neural Ninjas',
      filledRoles: ['BACKEND'],
      openRoles: ['FRONTEND', 'DESIGN'],
      interests: ['AI', 'HEALTH'],
      availability: ['SAT_DAY', 'SUN_DAY'],
      avgExperienceLevel: 3,
      college: 'IIIT Hyderabad',
      city: 'Hyderabad',
    };
    const captain = {
      roles: ['ML'],
      interests: ['AI'],
      availability: ['SAT_DAY'],
      experienceLevel: 3,
      college: 'IIIT Hyderabad',
      city: 'Hyderabad',
    };
    const builder = {
      roles: ['FRONTEND'],
      needs: ['BACKEND', 'ML'],
      interests: ['AI', 'FINTECH'],
      availability: ['SAT_DAY', 'SUN_DAY'],
      experienceLevel: 4,
      college: 'IIIT Hyderabad',
      city: 'Hyderabad',
    };

    const res = scoreTeam(team, captain, builder);
    expect(res.total).toBeGreaterThan(70);
    expect(res.parts.complementarity).toBe(30); // (2/2 + 1/2)/2 * 40 = 30
    expect(res.reasons).toContain('Team covers your BACKEND need');
    expect(res.reasons).toContain('Team needs your FRONTEND role');
  });

  it('generates deterministic reasons without duplicates', () => {
    const reasons = generateReasons(
      { roles: ['FRONTEND', 'frontend'], needs: ['BACKEND'], interests: ['AI', 'ai'], availability: ['SAT'], experienceLevel: 3, city: 'Delhi' },
      { roles: ['BACKEND'], needs: ['FRONTEND'], interests: ['AI'], availability: ['SAT'], experienceLevel: 3, city: 'Delhi' }
    );

    expect(reasons).toEqual([
      'Covers your BACKEND need',
      'You cover their FRONTEND need',
      'Both interested in AI',
      '1 overlapping availability slot',
      'Similar experience level',
      'Same city',
    ]);
  });
});
