import mongoose from 'mongoose';
import { MatchingError } from './errors.js';
import { DeckImpression } from './models/DeckImpression.js';
import { Swipe } from './models/Swipe.js';
import { getExternalModels } from './models/externalModels.js';
import { scorePair, scoreTeam } from './score.js';

export const MAX_CANDIDATE_POOL = 500;
export const MAX_RANKED_DECK = 50;
export const DEFAULT_PAGE_SIZE = 20;

const RECENT_24H_MS = 24 * 60 * 60 * 1000;
const RECENT_72H_MS = 72 * 60 * 60 * 1000;

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) return new mongoose.Types.ObjectId(String(id));
  throw new MatchingError(`Invalid ObjectId: ${id}`, 400, 'INVALID_ID');
}

function normalizeArrayFilter(value) {
  if (!value) return [];
  const rawList = Array.isArray(value) ? value : String(value).split(',');
  return rawList
    .map((item) => String(item).trim())
    .filter(Boolean);
}

function buildCaseInsensitiveRegexes(values) {
  return values.map((v) => new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
}

export function isEventDeadlinePassed(event, now = new Date()) {
  if (!event) return false;
  if (event.status === 'LOCKED' || event.status === 'ENDED' || event.status === 'CLOSED') {
    return true;
  }
  const deadline = event.teamFormationDeadline || event.deadline || event.registrationDeadline;
  if (!deadline) return false;
  return now.getTime() > new Date(deadline).getTime();
}

export function encodeCursor(offset) {
  return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

export function decodeCursor(cursor) {
  if (!cursor) return 0;
  try {
    const decoded = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    const offset = Number(decoded?.offset);
    return Number.isInteger(offset) && offset >= 0 ? offset : 0;
  } catch {
    return 0;
  }
}

export function paginateRankedDeck(rankedDeck, cursor = null, limit = DEFAULT_PAGE_SIZE) {
  const safeLimit = Math.min(MAX_RANKED_DECK, Math.max(1, Number(limit) || DEFAULT_PAGE_SIZE));
  const offset = decodeCursor(cursor);
  const items = rankedDeck.slice(offset, offset + safeLimit);
  const nextOffset = offset + items.length;
  const hasMore = nextOffset < rankedDeck.length;

  return {
    items,
    nextCursor: hasMore ? encodeCursor(nextOffset) : null,
    hasMore,
    totalRanked: rankedDeck.length,
  };
}

/**
 * Deterministic re-ranking that adjusts sort order without mutating the displayed
 * compatibilityScore or parts breakdown.
 */
export function computeRankScore(
  compatibilityResult,
  candidateMeta = {},
  { shownCount = 0, now = new Date(), roleAffinityBoost = 0 } = {}
) {
  const baseScore = compatibilityResult.total;
  let zeroAvailabilityPenalty = 0;
  let impressionPenalty = 0;
  let recencyBoost = 0;
  let boundedRoleBoost = 0;

  // Down-rank candidates with zero overlapping availability
  if ((compatibilityResult.parts?.availability ?? 0) === 0) {
    zeroAvailabilityPenalty = -8;
  }

  // Penalize profiles shown more than 3 times without user action
  if (shownCount > 3) {
    impressionPenalty = -Math.min(12, (shownCount - 3) * 3);
  }

  // Small recency boost for recently active profiles
  if (candidateMeta.lastActiveAt) {
    const ageMs = now.getTime() - new Date(candidateMeta.lastActiveAt).getTime();
    if (ageMs >= 0 && ageMs <= RECENT_24H_MS) {
      recencyBoost = 3;
    } else if (ageMs > RECENT_24H_MS && ageMs <= RECENT_72H_MS) {
      recencyBoost = 1.5;
    }
  }

  // Optional feedback-based role affinity boost (capped so formula stays dominant)
  if (roleAffinityBoost > 0) {
    boundedRoleBoost = Math.min(3, roleAffinityBoost);
  }

  const adjustment = zeroAvailabilityPenalty + impressionPenalty + recencyBoost + boundedRoleBoost;

  return {
    rankScore: Math.round((baseScore + adjustment) * 100) / 100,
    rankAdjustment: Math.round(adjustment * 100) / 100,
    rankFactors: {
      zeroAvailabilityPenalty,
      impressionPenalty,
      recencyBoost,
      roleAffinityBoost: Math.round(boundedRoleBoost * 100) / 100,
    },
  };
}

/**
 * Deterministic comparator:
 * 1) rankScore desc
 * 2) compatibilityScore desc
 * 3) lastActiveAt desc
 * 4) targetId asc (canonical tie-breaker)
 */
export function compareRankedCandidates(a, b) {
  if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
  if (b.compatibilityScore !== a.compatibilityScore) {
    return b.compatibilityScore - a.compatibilityScore;
  }
  const aActive = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
  const bActive = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
  if (bActive !== aActive) return bActive - aActive;
  return String(a.targetId).localeCompare(String(b.targetId));
}

/**
 * Builds role-affinity weights from the user's recent LIKE history (optional feedback boosting).
 */
async function buildRoleAffinityMap(eventId, userId, User) {
  const recentLikes = await Swipe.find({
    eventId,
    fromUser: userId,
    targetType: 'USER',
    action: { $in: ['LIKE', 'SUPER_LIKE'] },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('targetId')
    .lean();

  if (recentLikes.length === 0) return new Map();

  const likedUsers = await User.find({
    _id: { $in: recentLikes.map((s) => s.targetId) },
  })
    .select('roles')
    .lean();

  const counts = new Map();
  for (const u of likedUsers) {
    for (const role of u.roles || []) {
      const key = String(role).trim().toUpperCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 0.5);
    }
  }
  return counts;
}

/**
 * Revalidates cached deck items against live MongoDB privacy, block, ban, swipe,
 * team fullness, and deadline rules before returning them to the client.
 */
export async function revalidateDeckItems(
  eventId,
  viewerId,
  cachedItems = [],
  { now = new Date(), throwOnDeadline = true } = {}
) {
  if (!Array.isArray(cachedItems) || cachedItems.length === 0) {
    return [];
  }

  const eventObjId = toObjectId(eventId);
  const viewerObjId = toObjectId(viewerId);
  const { User, Event, Team, Membership, Block } = getExternalModels();

  const [event, activeSwipes, blocks, fullTeams] = await Promise.all([
    Event.findById(eventObjId).select('teamFormationDeadline deadline registrationDeadline status').lean(),
    Swipe.find({
      eventId: eventObjId,
      fromUser: viewerObjId,
      $or: [
        { action: { $in: ['LIKE', 'SUPER_LIKE'] } },
        { action: 'PASS', cooldownUntil: { $gt: now } },
      ],
    })
      .select('targetType targetId')
      .lean(),
    Block.find({
      $or: [
        { blockerId: viewerObjId },
        { blockedId: viewerObjId },
        { fromUser: viewerObjId },
        { toUser: viewerObjId },
      ],
    })
      .select('blockerId blockedId fromUser toUser')
      .lean(),
    Team.find({ eventId: eventObjId }).select('_id members maxSize isFull').lean(),
  ]);

  if (isEventDeadlinePassed(event, now)) {
    if (throwOnDeadline) {
      throw new MatchingError(
        'Event team formation deadline has passed',
        403,
        'EVENT_DEADLINE_PASSED'
      );
    }
    return [];
  }

  const swipedSet = new Set(activeSwipes.map((s) => `${s.targetType}:${String(s.targetId)}`));
  const blockedUserIds = new Set();
  for (const b of blocks) {
    for (const field of ['blockerId', 'blockedId', 'fromUser', 'toUser']) {
      if (b[field] && String(b[field]) !== String(viewerObjId)) {
        blockedUserIds.add(String(b[field]));
      }
    }
  }

  const fullTeamIds = new Set();
  const fullTeamUserIds = new Set();
  for (const team of fullTeams) {
    const maxSize = Number(team.maxSize) || 4;
    const members = Array.isArray(team.members) ? team.members : [];
    if (team.isFull || members.length >= maxSize) {
      fullTeamIds.add(String(team._id));
      for (const m of members) fullTeamUserIds.add(String(m));
    }
  }

  if (fullTeamIds.size > 0) {
    const memberships = await Membership.find({
      eventId: eventObjId,
      teamId: { $in: Array.from(fullTeamIds).map(toObjectId) },
      status: { $ne: 'LEFT' },
    })
      .select('userId')
      .lean();
    for (const m of memberships) {
      fullTeamUserIds.add(String(m.userId));
    }
  }

  const userTargetIds = cachedItems
    .filter((item) => item.targetType === 'USER')
    .map((item) => toObjectId(item.targetId));

  const bannedUserIds = new Set();
  if (userTargetIds.length > 0) {
    const bannedUsers = await User.find({
      _id: { $in: userTargetIds },
      $or: [{ isBanned: true }, { status: 'BANNED' }],
    })
      .select('_id')
      .lean();
    for (const u of bannedUsers) {
      bannedUserIds.add(String(u._id));
    }
  }

  return cachedItems.filter((item) => {
    const key = `${item.targetType}:${String(item.targetId)}`;
    if (swipedSet.has(key)) return false;

    if (item.targetType === 'USER') {
      const id = String(item.targetId);
      if (blockedUserIds.has(id)) return false;
      if (bannedUserIds.has(id)) return false;
      if (fullTeamUserIds.has(id)) return false;
    } else if (item.targetType === 'TEAM') {
      if (fullTeamIds.has(String(item.targetId))) return false;
      if (item.captainId && (blockedUserIds.has(String(item.captainId)) || bannedUserIds.has(String(item.captainId)))) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Generates and ranks up to TOP 50 recommendation cards for a user in a hackathon event.
 * Pre-filters in MongoDB (~500 candidates max) using indexed queries and field projection.
 */
export async function generateRankedDeck(
  eventId,
  viewerId,
  filters = {},
  { now = new Date(), throwOnDeadline = true, recordImpressions = false } = {}
) {
  const eventObjId = toObjectId(eventId);
  const viewerObjId = toObjectId(viewerId);
  const { User, Event, EventParticipant, Team, Membership, Block } = getExternalModels();

  const [event, viewer, participants, swipes, blocks, teams, memberships, impressions] =
    await Promise.all([
      Event.findById(eventObjId)
        .select('title teamFormationDeadline deadline registrationDeadline requireCompleteProfile status maxTeamSize deckVersion')
        .lean(),
      User.findById(viewerObjId)
        .select('name roles needs skills interests availability experienceLevel college city isBanned status profileCompleted')
        .lean(),
      EventParticipant.find({
        eventId: eventObjId,
        status: { $nin: ['LEFT', 'REMOVED', 'BANNED'] },
      })
        .select('userId roles needs')
        .lean(),
      Swipe.find({
        eventId: eventObjId,
        fromUser: viewerObjId,
      })
        .select('targetType targetId action cooldownUntil')
        .lean(),
      Block.find({
        $or: [
          { blockerId: viewerObjId },
          { blockedId: viewerObjId },
          { fromUser: viewerObjId },
          { toUser: viewerObjId },
        ],
      })
        .select('blockerId blockedId fromUser toUser')
        .lean(),
      Team.find({ eventId: eventObjId })
        .select('name captainId members maxSize isFull isRecruiting filledRoles openRoles interests availability avgExperienceLevel college city')
        .lean(),
      Membership.find({
        eventId: eventObjId,
        status: { $ne: 'LEFT' },
      })
        .select('teamId userId role')
        .lean(),
      DeckImpression.find({
        eventId: eventObjId,
        viewerId: viewerObjId,
      })
        .select('targetType targetId shownCount')
        .lean(),
    ]);

  if (!event) {
    throw new MatchingError('Hackathon event not found', 404, 'EVENT_NOT_FOUND');
  }
  if (!viewer) {
    throw new MatchingError('Current user not found', 404, 'USER_NOT_FOUND');
  }
  if (viewer.isBanned || viewer.status === 'BANNED') {
    throw new MatchingError('User account is banned', 403, 'USER_BANNED');
  }
  if (isEventDeadlinePassed(event, now)) {
    if (throwOnDeadline) {
      throw new MatchingError(
        'Event team formation deadline has passed',
        403,
        'EVENT_DEADLINE_PASSED'
      );
    }
    return { rankedDeck: [], event, deadlinePassed: true };
  }

  // Build exclusion sets
  const blockedUserIds = new Set();
  for (const b of blocks) {
    for (const field of ['blockerId', 'blockedId', 'fromUser', 'toUser']) {
      if (b[field] && String(b[field]) !== String(viewerObjId)) {
        blockedUserIds.add(String(b[field]));
      }
    }
  }

  const excludedSwipedUsers = new Set();
  const excludedSwipedTeams = new Set();
  for (const s of swipes) {
    const isActivePassCooldown =
      s.action === 'PASS' && s.cooldownUntil && new Date(s.cooldownUntil).getTime() > now.getTime();
    const isPermanentSwipe = s.action === 'LIKE' || s.action === 'SUPER_LIKE';
    if (isPermanentSwipe || isActivePassCooldown) {
      if (s.targetType === 'TEAM') excludedSwipedTeams.add(String(s.targetId));
      else excludedSwipedUsers.add(String(s.targetId));
    }
  }

  const fullTeamIds = new Set();
  const fullTeamUserIds = new Set();
  const teamMemberMap = new Map();

  for (const m of memberships) {
    const tid = String(m.teamId);
    if (!teamMemberMap.has(tid)) teamMemberMap.set(tid, new Set());
    teamMemberMap.get(tid).add(String(m.userId));
  }

  for (const team of teams) {
    const tid = String(team._id);
    const maxSize = Number(team.maxSize || event.maxTeamSize) || 4;
    const memberSet = teamMemberMap.get(tid) || new Set();
    for (const m of team.members || []) memberSet.add(String(m));

    if (team.isFull || memberSet.size >= maxSize) {
      fullTeamIds.add(tid);
      for (const uid of memberSet) {
        fullTeamUserIds.add(uid);
      }
    }
  }

  // Participant map allows event-scoped roles/needs overrides if present
  const participantMeta = new Map();
  const participantUserIds = [];
  for (const p of participants) {
    const uid = String(p.userId);
    participantMeta.set(uid, p);
    if (
      uid !== String(viewerObjId) &&
      !blockedUserIds.has(uid) &&
      !excludedSwipedUsers.has(uid) &&
      !fullTeamUserIds.has(uid)
    ) {
      participantUserIds.push(toObjectId(uid));
    }
  }

  const impressionMap = new Map();
  for (const imp of impressions) {
    impressionMap.set(`${imp.targetType}:${String(imp.targetId)}`, imp.shownCount || 0);
  }

  const targetTypeFilter = String(filters.targetType || 'ALL').toUpperCase();
  const roleFilters = normalizeArrayFilter(filters.roles || filters.role);
  const availFilters = normalizeArrayFilter(filters.availability);
  const skillFilters = normalizeArrayFilter(filters.skills || filters.skill);
  const requireComplete =
    filters.requireCompleteProfile !== undefined
      ? Boolean(filters.requireCompleteProfile)
      : Boolean(event.requireCompleteProfile);

  const rankedItems = [];
  const roleAffinityMap = await buildRoleAffinityMap(eventObjId, viewerObjId, User);

  // 1) Candidate USER generation & scoring
  if ((targetTypeFilter === 'ALL' || targetTypeFilter === 'USER') && participantUserIds.length > 0) {
    const userQuery = {
      _id: { $in: participantUserIds },
      isBanned: { $ne: true },
      status: { $ne: 'BANNED' },
    };

    if (requireComplete) {
      userQuery.profileCompleted = true;
      userQuery['roles.0'] = { $exists: true };
      userQuery['interests.0'] = { $exists: true };
      userQuery['availability.0'] = { $exists: true };
    }

    if (roleFilters.length > 0) {
      userQuery.roles = { $in: buildCaseInsensitiveRegexes(roleFilters) };
    }

    if (availFilters.length > 0) {
      userQuery.availability = { $in: buildCaseInsensitiveRegexes(availFilters) };
    }

    if (skillFilters.length > 0) {
      const skillRegexes = buildCaseInsensitiveRegexes(skillFilters);
      userQuery.$or = [
        { skills: { $in: skillRegexes } },
        { 'skills.name': { $in: skillRegexes } },
      ];
    }

    const candidates = await User.find(userQuery)
      .select(
        'name avatarUrl bio college city roles needs skills interests availability experienceLevel profileCompleted lastActiveAt'
      )
      .limit(MAX_CANDIDATE_POOL)
      .lean();

    for (const candidate of candidates) {
      const pOverride = participantMeta.get(String(candidate._id));
      const candidateProfile = {
        ...candidate,
        roles:
          Array.isArray(pOverride?.roles) && pOverride.roles.length > 0
            ? pOverride.roles
            : candidate.roles,
        needs:
          Array.isArray(pOverride?.needs) && pOverride.needs.length > 0
            ? pOverride.needs
            : candidate.needs,
      };

      const score = scorePair(viewer, candidateProfile);
      const shownCount = impressionMap.get(`USER:${String(candidate._id)}`) || 0;

      let affinityBoost = 0;
      for (const r of candidateProfile.roles || []) {
        affinityBoost += roleAffinityMap.get(String(r).trim().toUpperCase()) || 0;
      }

      const { rankScore, rankAdjustment, rankFactors } = computeRankScore(score, candidate, {
        shownCount,
        now,
        roleAffinityBoost: affinityBoost,
      });

      rankedItems.push({
        targetType: 'USER',
        targetId: String(candidate._id),
        compatibilityScore: score.total,
        scoreBreakdown: score.parts,
        reasons: score.reasons,
        rankScore,
        rankAdjustment,
        rankFactors,
        shownCount,
        lastActiveAt: candidate.lastActiveAt || null,
        profile: {
          _id: String(candidate._id),
          name: candidate.name,
          avatarUrl: candidate.avatarUrl || '',
          bio: candidate.bio || '',
          college: candidate.college || '',
          city: candidate.city || '',
          roles: candidateProfile.roles || [],
          needs: candidateProfile.needs || [],
          skills: candidate.skills || [],
          interests: candidate.interests || [],
          availability: candidate.availability || [],
          experienceLevel: candidate.experienceLevel,
        },
      });
    }
  }

  // 2) Candidate TEAM cards (for solo builders browsing open teams)
  if (targetTypeFilter === 'ALL' || targetTypeFilter === 'TEAM') {
    const eligibleTeams = teams.filter((team) => {
      const tid = String(team._id);
      if (fullTeamIds.has(tid)) return false;
      if (team.isRecruiting === false) return false;
      if (excludedSwipedTeams.has(tid)) return false;

      const capId = String(team.captainId);
      if (capId === String(viewerObjId)) return false;
      if (blockedUserIds.has(capId)) return false;

      const memberSet = teamMemberMap.get(tid) || new Set();
      if (memberSet.has(String(viewerObjId))) return false;
      if ((team.members || []).some((m) => String(m) === String(viewerObjId))) return false;

      if (roleFilters.length > 0) {
        const openRolesUpper = new Set((team.openRoles || []).map((r) => String(r).toUpperCase()));
        if (!roleFilters.some((rf) => openRolesUpper.has(rf.toUpperCase()))) return false;
      }

      if (availFilters.length > 0) {
        const availUpper = new Set((team.availability || []).map((a) => String(a).toUpperCase()));
        if (!availFilters.some((af) => availUpper.has(af.toUpperCase()))) return false;
      }

      return true;
    });

    if (eligibleTeams.length > 0) {
      const captainIds = eligibleTeams.map((t) => toObjectId(t.captainId));
      const captains = await User.find({
        _id: { $in: captainIds },
        isBanned: { $ne: true },
        status: { $ne: 'BANNED' },
      })
        .select('name avatarUrl roles needs interests availability experienceLevel college city lastActiveAt')
        .lean();

      const captainMap = new Map(captains.map((c) => [String(c._id), c]));

      for (const team of eligibleTeams) {
        const captain = captainMap.get(String(team.captainId));
        if (!captain) continue; // captain was banned or missing

        const score = scoreTeam(team, captain, viewer);
        const shownCount = impressionMap.get(`TEAM:${String(team._id)}`) || 0;
        const { rankScore, rankAdjustment } = computeRankScore(
          score,
          { lastActiveAt: captain.lastActiveAt },
          { shownCount, now }
        );

        rankedItems.push({
          targetType: 'TEAM',
          targetId: String(team._id),
          captainId: String(team.captainId),
          compatibilityScore: score.total,
          scoreBreakdown: score.parts,
          reasons: score.reasons,
          rankScore,
          rankAdjustment,
          shownCount,
          lastActiveAt: captain.lastActiveAt || null,
          team: {
            _id: String(team._id),
            name: team.name,
            captainId: String(team.captainId),
            captainName: captain.name,
            filledRoles: team.filledRoles || [],
            openRoles: team.openRoles || [],
            interests: team.interests || [],
            availability: team.availability || captain.availability || [],
            memberCount: (team.members || []).length || 1,
            maxSize: team.maxSize || event.maxTeamSize || 4,
            college: team.college || captain.college || '',
            city: team.city || captain.city || '',
          },
        });
      }
    }
  }

  rankedItems.sort(compareRankedCandidates);
  const rankedDeck = rankedItems.slice(0, MAX_RANKED_DECK);

  if (recordImpressions && rankedDeck.length > 0) {
    const ops = rankedDeck.slice(0, DEFAULT_PAGE_SIZE).map((item) => ({
      updateOne: {
        filter: {
          eventId: eventObjId,
          viewerId: viewerObjId,
          targetType: item.targetType,
          targetId: toObjectId(item.targetId),
        },
        update: {
          $inc: { shownCount: 1 },
          $set: { lastShownAt: now },
        },
        upsert: true,
      },
    }));
    await DeckImpression.bulkWrite(ops, { ordered: false });
  }

  return { rankedDeck, event, deadlinePassed: false };
}

/**
 * High-level deck retrieval with pagination (without Redis; Phase 3 wraps this with cache-aside).
 */
export async function getDeckFromDatabase(eventId, viewerId, query = {}) {
  const { cursor = null, limit = DEFAULT_PAGE_SIZE, ...filters } = query;
  const { rankedDeck } = await generateRankedDeck(eventId, viewerId, filters);
  return paginateRankedDeck(rankedDeck, cursor, limit);
}
