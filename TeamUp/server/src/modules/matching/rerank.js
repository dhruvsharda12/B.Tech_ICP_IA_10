const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes per-role affinity boost from a builder's historical LIKE/SUPER swipes (P2 LEARN-1).
 * If a builder likes candidates with a role >= 2 times, that role receives up to +6 rank points.
 */
export function buildRoleAffinity(likedRoleLists = []) {
  const counts = new Map();
  let totalLikes = 0;
  for (const roles of likedRoleLists) {
    if (!Array.isArray(roles)) continue;
    totalLikes += 1;
    for (const role of new Set(roles)) {
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
  }
  const affinity = new Map();
  if (totalLikes < 2) return affinity;
  for (const [role, count] of counts.entries()) {
    if (count >= 2) {
      const share = count / totalLikes;
      affinity.set(role, Math.min(6, Math.round(share * 8 * 10) / 10));
    }
  }
  return affinity;
}

export function rerankCandidates(candidates, { impressions = new Map(), roleAffinity = new Map(), now = Date.now() } = {}) {
  return candidates
    .map((item) => {
      let rankScore = item.scoreResult.rawTotal;
      const adjustments = [];

      // Down-rank candidates with zero availability overlap
      if (item.scoreResult.noAvailabilityOverlap) {
        rankScore -= 6;
        adjustments.push('No availability overlap (-6)');
      }

      // Penalize profiles shown > 3 times without action
      const seenCount = impressions.get(item.id) ?? 0;
      if (seenCount > 3) {
        const penalty = Math.min(18, (seenCount - 3) * 4);
        rankScore -= penalty;
        adjustments.push(`Shown ${seenCount} times (-${penalty})`);
      }

      // Small boost for recently active builders (< 24h)
      if (item.lastActiveAt) {
        const activeMs = new Date(item.lastActiveAt).getTime();
        if (Number.isFinite(activeMs) && now - activeMs < DAY_MS) {
          rankScore += 3;
          adjustments.push('Active today (+3)');
        }
      }

      // P2 feedback learning boost for preferred roles
      let bestBoost = 0;
      let boostedRole = null;
      for (const role of item.roles ?? []) {
        const boost = roleAffinity.get(role) ?? 0;
        if (boost > bestBoost) {
          bestBoost = boost;
          boostedRole = role;
        }
      }
      if (bestBoost > 0) {
        rankScore += bestBoost;
        adjustments.push(`Preferred ${boostedRole} role (+${bestBoost})`);
      }

      return {
        ...item,
        rankScore: Math.round(rankScore * 10) / 10,
        why: {
          ...item.scoreResult.parts,
          reasons: item.scoreResult.reasons,
          ...(adjustments.length ? { adjustments } : {}),
        },
        score: Math.max(0, Math.min(100, item.scoreResult.total)),
      };
    })
    .sort((a, b) => b.rankScore - a.rankScore || b.score - a.score || a.id.localeCompare(b.id));
}
