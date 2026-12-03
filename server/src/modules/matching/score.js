/**
 * Pure, deterministic compatibility scoring engine for TeamUp (Member 2).
 *
 * Scoring formula (PS 10):
 *   Score = 40 * C + 20 * I + 20 * A + 10 * E + 10 * P
 *
 * Where:
 *   C = Average of the proportion of A's needs covered by B's roles and B's needs covered by A's roles.
 *   I = Jaccard similarity of interests.
 *   A = Intersection of availability slots divided by their union.
 *   E = 1 - abs(A.experienceLevel - B.experienceLevel) / 4.
 *   P = 1 for same college, 0.6 for same city, otherwise 0.3.
 *
 * Zero-denominator and missing-attribute policy:
 *   - Empty needs on either side yields 0 coverage for that side (prevents rewarding blank profiles).
 *   - Empty interest or availability unions yield 0 (safe 0/0 guard).
 *   - Missing or non-numeric experienceLevel on either side yields 0 (prevents unearned experience points).
 *   - Missing college or city falls back down the hierarchy (same college -> same city -> 0.3 baseline).
 */

const WEIGHTS = Object.freeze({
  COMPLEMENTARITY: 40,
  INTERESTS: 20,
  AVAILABILITY: 20,
  EXPERIENCE: 10,
  PROXIMITY: 10,
});

function roundToOneDecimal(value) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

/**
 * Normalizes an array of strings or slot objects into a Map<canonicalKey, displayLabel>.
 */
function toNormalizedMap(items, { uppercaseLabel = false } = {}) {
  const map = new Map();
  if (!Array.isArray(items)) return map;

  for (const item of items) {
    let raw = '';
    if (typeof item === 'string') {
      raw = item.trim();
    } else if (item && typeof item === 'object') {
      // Support structured availability slots such as { day: 'SAT', slot: 'MORNING' }
      const day = item.day ? String(item.day).trim() : '';
      const slot = item.slot || item.period || item.time || '';
      raw = [day, String(slot).trim()].filter(Boolean).join('_');
    }

    if (!raw) continue;
    const key = raw.toUpperCase();
    if (!map.has(key)) {
      map.set(key, uppercaseLabel ? key : raw);
    }
  }

  return map;
}

function getIntersectionKeys(mapA, mapB) {
  const shared = [];
  for (const key of mapA.keys()) {
    if (mapB.has(key)) {
      shared.push(key);
    }
  }
  return shared;
}

function isValidExperience(value) {
  if (value === null || value === undefined || value === '') return false;
  const num = Number(value);
  return Number.isFinite(num);
}

/**
 * C = Average of (proportion of A's needs covered by B's roles)
 *     and (proportion of B's needs covered by A's roles).
 *
 * If one side has empty needs, its coverage proportion is 0 so blank profiles
 * do not receive artificial complementarity points.
 */
export function calculateComplementarity(a = {}, b = {}) {
  const aNeeds = toNormalizedMap(a?.needs ?? a?.lookingFor, { uppercaseLabel: true });
  const aRoles = toNormalizedMap(a?.roles, { uppercaseLabel: true });
  const bNeeds = toNormalizedMap(b?.needs ?? b?.lookingFor, { uppercaseLabel: true });
  const bRoles = toNormalizedMap(b?.roles, { uppercaseLabel: true });

  const aCoveredCount = aNeeds.size === 0 ? 0 : getIntersectionKeys(aNeeds, bRoles).length;
  const bCoveredCount = bNeeds.size === 0 ? 0 : getIntersectionKeys(bNeeds, aRoles).length;

  const aProp = aNeeds.size === 0 ? 0 : aCoveredCount / aNeeds.size;
  const bProp = bNeeds.size === 0 ? 0 : bCoveredCount / bNeeds.size;

  return (aProp + bProp) / 2;
}

/**
 * I = Jaccard similarity = |A ∩ B| / |A ∪ B|.
 * Returns 0 when both sets are empty.
 */
export function calculateJaccard(listA = [], listB = []) {
  const mapA = toNormalizedMap(listA);
  const mapB = toNormalizedMap(listB);

  const intersectionCount = getIntersectionKeys(mapA, mapB).length;
  const unionSize = mapA.size + mapB.size - intersectionCount;

  if (unionSize === 0) return 0;
  return intersectionCount / unionSize;
}

/**
 * A = Intersection of availability slots divided by their union.
 * Returns 0 when both availability lists are empty.
 */
export function calculateAvailability(slotsA = [], slotsB = []) {
  return calculateJaccard(slotsA, slotsB);
}

/**
 * E = 1 - abs(A.experienceLevel - B.experienceLevel) / 4.
 * Clamped to [0, 1]. Returns 0 if either experienceLevel is missing/invalid.
 */
export function calculateExperience(expA, expB) {
  if (!isValidExperience(expA) || !isValidExperience(expB)) {
    return 0;
  }

  const diff = Math.min(4, Math.abs(Number(expA) - Number(expB)));
  return Math.max(0, 1 - diff / 4);
}

/**
 * P = 1 for same college, 0.6 for same city, otherwise 0.3.
 */
export function calculateProximity(a = {}, b = {}) {
  const collegeA = normalizeText(a?.college);
  const collegeB = normalizeText(b?.college);
  if (collegeA && collegeB && collegeA === collegeB) {
    return 1;
  }

  const cityA = normalizeText(a?.city);
  const cityB = normalizeText(b?.city);
  if (cityA && cityB && cityA === cityB) {
    return 0.6;
  }

  return 0.3;
}

/**
 * Generates deterministic, human-readable explanations for a scored pair or team match.
 */
export function generateReasons(a = {}, b = {}, metrics = {}) {
  const reasons = [];
  const isTeam = Boolean(metrics.isTeam);

  const aNeeds = toNormalizedMap(a?.needs ?? a?.lookingFor, { uppercaseLabel: true });
  const aRoles = toNormalizedMap(a?.roles, { uppercaseLabel: true });
  const bNeeds = toNormalizedMap(b?.needs ?? b?.lookingFor, { uppercaseLabel: true });
  const bRoles = toNormalizedMap(b?.roles, { uppercaseLabel: true });

  const aNeedsCovered = getIntersectionKeys(aNeeds, bRoles);
  for (const roleKey of aNeedsCovered) {
    reasons.push(
      isTeam ? `Team covers your ${roleKey} need` : `Covers your ${roleKey} need`
    );
  }

  const bNeedsCovered = getIntersectionKeys(bNeeds, aRoles);
  for (const roleKey of bNeedsCovered) {
    reasons.push(
      isTeam ? `Team needs your ${roleKey} role` : `You cover their ${roleKey} need`
    );
  }

  const interestsA = toNormalizedMap(a?.interests);
  const interestsB = toNormalizedMap(b?.interests);
  const sharedInterestKeys = getIntersectionKeys(interestsA, interestsB);
  for (const key of sharedInterestKeys) {
    const label = interestsA.get(key) || interestsB.get(key) || key;
    reasons.push(`Both interested in ${label}`);
  }

  const availA = toNormalizedMap(a?.availability);
  const availB = toNormalizedMap(b?.availability);
  const sharedAvailCount = getIntersectionKeys(availA, availB).length;
  if (sharedAvailCount > 0) {
    reasons.push(
      `${sharedAvailCount} overlapping availability ${sharedAvailCount === 1 ? 'slot' : 'slots'}`
    );
  }

  const expScore =
    typeof metrics.E === 'number'
      ? metrics.E
      : calculateExperience(a?.experienceLevel, b?.experienceLevel);
  if (expScore >= 0.75) {
    reasons.push('Similar experience level');
  }

  const proxScore =
    typeof metrics.P === 'number' ? metrics.P : calculateProximity(a, b);
  if (proxScore === 1) {
    reasons.push('Same college');
  } else if (proxScore === 0.6) {
    reasons.push('Same city');
  }

  return reasons;
}

/**
 * Computes deterministic compatibility score and component breakdown between two user profiles.
 */
export function scorePair(a = {}, b = {}, options = {}) {
  const C = calculateComplementarity(a, b);
  const I = calculateJaccard(a?.interests, b?.interests);
  const A = calculateAvailability(a?.availability, b?.availability);
  const E = calculateExperience(a?.experienceLevel, b?.experienceLevel);
  const P = calculateProximity(a, b);

  const rawParts = {
    complementarity: WEIGHTS.COMPLEMENTARITY * C,
    interests: WEIGHTS.INTERESTS * I,
    availability: WEIGHTS.AVAILABILITY * A,
    experience: WEIGHTS.EXPERIENCE * E,
    proximity: WEIGHTS.PROXIMITY * P,
  };

  const rawTotal =
    rawParts.complementarity +
    rawParts.interests +
    rawParts.availability +
    rawParts.experience +
    rawParts.proximity;

  return {
    total: Math.round(rawTotal),
    parts: {
      complementarity: roundToOneDecimal(rawParts.complementarity),
      interests: roundToOneDecimal(rawParts.interests),
      availability: roundToOneDecimal(rawParts.availability),
      experience: roundToOneDecimal(rawParts.experience),
      proximity: roundToOneDecimal(rawParts.proximity),
    },
    reasons: generateReasons(a, b, {
      C,
      I,
      A,
      E,
      P,
      isTeam: Boolean(options.isTeam),
    }),
  };
}

/**
 * Computes compatibility between a solo builder and a team card (team + captain context).
 * Team needs come from team.openRoles/team.needs; team roles combine filled roles and captain roles.
 */
export function scoreTeam(team = {}, captain = {}, builder = {}) {
  const mergedRoles = [
    ...(Array.isArray(team?.filledRoles) ? team.filledRoles : []),
    ...(Array.isArray(team?.roles) ? team.roles : []),
    ...(Array.isArray(captain?.roles) ? captain.roles : []),
  ];

  const teamNeeds =
    Array.isArray(team?.openRoles) && team.openRoles.length > 0
      ? team.openRoles
      : Array.isArray(team?.needs) && team.needs.length > 0
        ? team.needs
        : captain?.needs || [];

  const mergedInterests = [
    ...(Array.isArray(team?.interests) ? team.interests : []),
    ...(Array.isArray(team?.tags) ? team.tags : []),
    ...(Array.isArray(captain?.interests) ? captain.interests : []),
  ];

  const teamAvailability =
    Array.isArray(team?.availability) && team.availability.length > 0
      ? team.availability
      : captain?.availability || [];

  const teamProfile = {
    roles: mergedRoles,
    needs: teamNeeds,
    interests: mergedInterests,
    availability: teamAvailability,
    experienceLevel: team?.avgExperienceLevel ?? captain?.experienceLevel,
    college: team?.college ?? captain?.college,
    city: team?.city ?? captain?.city,
  };

  return scorePair(builder, teamProfile, { isTeam: true });
}
