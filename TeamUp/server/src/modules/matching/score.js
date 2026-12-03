const round1 = (value) => Math.round(value * 10) / 10;

const normList = (items) =>
  [...new Set((items ?? []).map((item) => String(item).trim()).filter(Boolean))];

const normLowerSet = (items) =>
  new Set(normList(items).map((item) => item.toLowerCase()));

function coverageRatio(needs, roles) {
  const cleanNeeds = normList(needs);
  if (!cleanNeeds.length) return { ratio: null, matched: [] };
  const roleSet = normLowerSet(roles);
  const matched = cleanNeeds.filter((need) => roleSet.has(need.toLowerCase()));
  return { ratio: matched.length / cleanNeeds.length, matched };
}

function jaccard(left, right) {
  const a = normLowerSet(left);
  const b = normLowerSet(right);
  if (!a.size && !b.size) return { ratio: 0, shared: [] };
  const union = new Set([...a, ...b]);
  const shared = normList(left).filter((item) => b.has(item.toLowerCase()));
  return { ratio: shared.length / union.size, shared };
}

export function scorePair(viewer, candidate, options = {}) {
  const viewerNeeds = options.viewerNeeds ?? viewer.needs ?? [];
  const candidateNeeds = options.candidateNeeds ?? candidate.needs ?? [];

  const aCov = coverageRatio(viewerNeeds, candidate.roles);
  const bCov = coverageRatio(candidateNeeds, viewer.roles);

  let complementRatio;
  if (aCov.ratio !== null && bCov.ratio !== null) {
    complementRatio = (aCov.ratio + bCov.ratio) / 2;
  } else if (aCov.ratio !== null) {
    complementRatio = aCov.ratio;
  } else if (bCov.ratio !== null) {
    complementRatio = bCov.ratio;
  } else {
    const sharedRoles = jaccard(viewer.roles, candidate.roles).shared.length;
    complementRatio = sharedRoles === 0 && normList(candidate.roles).length > 0 ? 0.6 : 0.25;
  }

  const interestsEval = jaccard(viewer.interests, candidate.interests);
  const availEval = jaccard(viewer.availability, candidate.availability);

  const levelA = Number(viewer.experienceLevel ?? 2);
  const levelB = Number(candidate.experienceLevel ?? 2);
  const experienceRatio = Math.max(0, 1 - Math.abs(levelA - levelB) / 4);

  const sameCollege = Boolean(
    viewer.college && candidate.college
    && viewer.college.trim().toLowerCase() === candidate.college.trim().toLowerCase(),
  );
  const sameCity = Boolean(
    viewer.city && candidate.city
    && viewer.city.trim().toLowerCase() === candidate.city.trim().toLowerCase(),
  );
  const proximityRatio = sameCollege ? 1 : sameCity ? 0.6 : 0.3;

  const rawParts = {
    complementarity: 40 * complementRatio,
    interests: 20 * interestsEval.ratio,
    availability: 20 * availEval.ratio,
    experience: 10 * experienceRatio,
    proximity: 10 * proximityRatio,
  };

  const rawTotal =
    rawParts.complementarity
    + rawParts.interests
    + rawParts.availability
    + rawParts.experience
    + rawParts.proximity;

  const reasons = [];
  if (aCov.matched.length) reasons.push(`Covers your ${aCov.matched.join(', ')} need`);
  if (bCov.matched.length) reasons.push(`You cover their ${bCov.matched.join(', ')} need`);
  if (interestsEval.shared.length) reasons.push(`Both into ${interestsEval.shared.slice(0, 3).join(', ')}`);
  if (availEval.shared.length) reasons.push(`${availEval.shared.slice(0, 2).join(', ')} overlap`);
  if (sameCollege) reasons.push('Same college');
  else if (sameCity) reasons.push('Same city');
  if (!reasons.length) reasons.push('Active builder in this hackathon');

  return {
    total: Math.round(rawTotal),
    rawTotal,
    noAvailabilityOverlap: normList(viewer.availability).length > 0
      && normList(candidate.availability).length > 0
      && availEval.shared.length === 0,
    parts: {
      complementarity: round1(rawParts.complementarity),
      interests: round1(rawParts.interests),
      availability: round1(rawParts.availability),
      experience: round1(rawParts.experience),
      proximity: round1(rawParts.proximity),
    },
    reasons,
  };
}

export function scoreTeam(team, captain, builder) {
  const openRoles = normList(team.openRoles);
  const cov = coverageRatio(openRoles, builder.roles);
  const complementRatio = cov.ratio ?? 0;

  const ref = captain ?? {};
  const interestsEval = jaccard(builder.interests, ref.interests);
  const availEval = jaccard(builder.availability, ref.availability);
  const levelA = Number(builder.experienceLevel ?? 2);
  const levelB = Number(ref.experienceLevel ?? 2);
  const experienceRatio = Math.max(0, 1 - Math.abs(levelA - levelB) / 4);

  const sameCollege = Boolean(
    builder.college && ref.college
    && builder.college.trim().toLowerCase() === ref.college.trim().toLowerCase(),
  );
  const sameCity = Boolean(
    builder.city && ref.city
    && builder.city.trim().toLowerCase() === ref.city.trim().toLowerCase(),
  );
  const proximityRatio = sameCollege ? 1 : sameCity ? 0.6 : 0.3;

  const rawParts = {
    complementarity: 40 * complementRatio,
    interests: 20 * interestsEval.ratio,
    availability: 20 * availEval.ratio,
    experience: 10 * experienceRatio,
    proximity: 10 * proximityRatio,
  };

  const rawTotal =
    rawParts.complementarity
    + rawParts.interests
    + rawParts.availability
    + rawParts.experience
    + rawParts.proximity;

  const reasons = [];
  if (cov.matched.length) reasons.push(`Team needs your ${cov.matched.join(', ')} role`);
  if (interestsEval.shared.length) reasons.push(`Shared interest in ${interestsEval.shared.slice(0, 2).join(', ')}`);
  if (availEval.shared.length) reasons.push(`${availEval.shared.slice(0, 2).join(', ')} overlap`);
  if (sameCollege) reasons.push('Captain from same college');
  else if (sameCity) reasons.push('Captain in same city');

  return {
    total: Math.round(rawTotal),
    rawTotal,
    noAvailabilityOverlap: availEval.shared.length === 0,
    parts: {
      complementarity: round1(rawParts.complementarity),
      interests: round1(rawParts.interests),
      availability: round1(rawParts.availability),
      experience: round1(rawParts.experience),
      proximity: round1(rawParts.proximity),
    },
    reasons: reasons.length ? reasons : [`Recruiting ${openRoles.join(', ') || 'teammates'}`],
  };
}
