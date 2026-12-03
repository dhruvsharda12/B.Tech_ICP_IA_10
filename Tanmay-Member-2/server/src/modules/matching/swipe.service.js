import mongoose from 'mongoose';
import { invalidateOnSwipe, invalidateOnUndo } from './cache.service.js';
import { isEventDeadlinePassed } from './deck.service.js';
import { MatchingError } from './errors.js';
import { createMatchAtomically } from './match.service.js';
import { DeckImpression } from './models/DeckImpression.js';
import { Match, buildPairKey } from './models/Match.js';
import { Swipe } from './models/Swipe.js';
import { getExternalModels } from './models/externalModels.js';
import {
  consumeDailySwipeQuota,
  consumeDailyUndoQuota,
  getQuotaStatus,
  refundDailySwipeQuota,
} from './quota.service.js';
import { getRedisClient } from './redis.client.js';

export const PASS_COOLDOWN_DAYS = 7;
const PASS_COOLDOWN_MS = PASS_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
const ALLOWED_ACTIONS = new Set(['LIKE', 'PASS', 'SUPER_LIKE']);
const ALLOWED_TARGET_TYPES = new Set(['USER', 'TEAM']);

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) return new mongoose.Types.ObjectId(String(id));
  throw new MatchingError(`Invalid ObjectId: ${id}`, 400, 'INVALID_ID');
}

/**
 * Validates target eligibility (exists, not self, not blocked in either direction, not banned).
 */
async function validateSwipeContext({ eventObjId, fromUserObjId, targetType, targetObjId, now }) {
  const { User, Event, Team, Block } = getExternalModels();

  const [event, actor, blockExists] = await Promise.all([
    Event.findById(eventObjId)
      .select('teamFormationDeadline deadline registrationDeadline status')
      .lean(),
    User.findById(fromUserObjId).select('isBanned status').lean(),
    targetType === 'USER'
      ? Block.findOne({
          $or: [
            { blockerId: fromUserObjId, blockedId: targetObjId },
            { blockerId: targetObjId, blockedId: fromUserObjId },
            { fromUser: fromUserObjId, toUser: targetObjId },
            { fromUser: targetObjId, toUser: fromUserObjId },
          ],
        })
          .select('_id')
          .lean()
      : null,
  ]);

  if (!event) {
    throw new MatchingError('Hackathon event not found', 404, 'EVENT_NOT_FOUND');
  }
  if (isEventDeadlinePassed(event, now)) {
    throw new MatchingError(
      'Event team formation deadline has passed',
      403,
      'EVENT_DEADLINE_PASSED'
    );
  }
  if (!actor || actor.isBanned || actor.status === 'BANNED') {
    throw new MatchingError('User is banned or unavailable', 403, 'USER_BANNED');
  }

  if (targetType === 'USER') {
    if (String(fromUserObjId) === String(targetObjId)) {
      throw new MatchingError('Cannot swipe on yourself', 400, 'SELF_SWIPE_NOT_ALLOWED');
    }
    if (blockExists) {
      throw new MatchingError('Cannot swipe on a blocked user', 403, 'USER_BLOCKED');
    }
    const targetUser = await User.findById(targetObjId).select('isBanned status').lean();
    if (!targetUser) {
      throw new MatchingError('Target user not found', 404, 'TARGET_NOT_FOUND');
    }
    if (targetUser.isBanned || targetUser.status === 'BANNED') {
      throw new MatchingError('Target user is banned', 403, 'TARGET_BANNED');
    }
    return { captainId: null, team: null };
  }

  // TEAM targetType (coordinated with Member 3)
  const team = await Team.findOne({ _id: targetObjId, eventId: eventObjId })
    .select('captainId members maxSize isFull')
    .lean();
  if (!team) {
    throw new MatchingError('Target team not found in this event', 404, 'TARGET_NOT_FOUND');
  }
  if (String(team.captainId) === String(fromUserObjId)) {
    throw new MatchingError('Cannot swipe on your own team', 400, 'SELF_SWIPE_NOT_ALLOWED');
  }
  if (team.isFull || (team.members || []).length >= (team.maxSize || 4)) {
    throw new MatchingError('Team is already full', 409, 'TEAM_FULL');
  }

  const captainBlocked = await Block.findOne({
    $or: [
      { blockerId: fromUserObjId, blockedId: team.captainId },
      { blockerId: team.captainId, blockedId: fromUserObjId },
      { fromUser: fromUserObjId, toUser: team.captainId },
      { fromUser: team.captainId, toUser: fromUserObjId },
    ],
  })
    .select('_id')
    .lean();

  if (captainBlocked) {
    throw new MatchingError('Cannot swipe on a team with a blocked captain', 403, 'USER_BLOCKED');
  }

  return { captainId: team.captainId, team };
}

/**
 * Commits a directional swipe (LIKE | PASS | SUPER_LIKE), enforces daily limits & cooldowns,
 * handles idempotent duplicate requests, and checks/creates mutual matches atomically.
 */
export async function recordSwipe(
  { eventId, fromUser, targetType = 'USER', targetId, action, compatibilityScore = null },
  { redis = getRedisClient(), now = new Date() } = {}
) {
  const normalizedType = String(targetType || 'USER').toUpperCase();
  const normalizedAction = String(action || '').toUpperCase();

  if (!ALLOWED_TARGET_TYPES.has(normalizedType)) {
    throw new MatchingError('targetType must be USER or TEAM', 400, 'INVALID_TARGET_TYPE');
  }
  if (!ALLOWED_ACTIONS.has(normalizedAction)) {
    throw new MatchingError('action must be LIKE, PASS, or SUPER_LIKE', 400, 'INVALID_ACTION');
  }

  const eventObjId = toObjectId(eventId);
  const fromUserObjId = toObjectId(fromUser);
  const targetObjId = toObjectId(targetId);

  const { captainId } = await validateSwipeContext({
    eventObjId,
    fromUserObjId,
    targetType: normalizedType,
    targetObjId,
    now,
  });

  // Check if a swipe already exists for idempotency / cooldown checks
  const existing = await Swipe.findOne({
    eventId: eventObjId,
    fromUser: fromUserObjId,
    targetType: normalizedType,
    targetId: targetObjId,
  }).lean();

  const cooldownUntil =
    normalizedAction === 'PASS' ? new Date(now.getTime() + PASS_COOLDOWN_MS) : null;

  if (existing) {
    const hasActiveCooldown =
      existing.action === 'PASS' &&
      existing.cooldownUntil &&
      new Date(existing.cooldownUntil).getTime() > now.getTime();

    // Idempotent retry: same action (or active PASS re-sent) -> return current state without charging quota
    if (existing.action === normalizedAction && (normalizedAction !== 'PASS' || hasActiveCooldown)) {
      let existingMatch = null;
      if (normalizedAction === 'LIKE' || normalizedAction === 'SUPER_LIKE') {
        const partnerId = normalizedType === 'TEAM' ? captainId : targetObjId;
        const pairKey = buildPairKey(
          fromUserObjId,
          partnerId,
          normalizedType,
          normalizedType === 'TEAM' ? targetObjId : null
        );
        existingMatch = await Match.findOne({ eventId: eventObjId, pairKey }).lean();
      }
      const quota = await getQuotaStatus(fromUserObjId, { redis, now });
      return {
        matched: Boolean(existingMatch),
        matchId: existingMatch ? String(existingMatch._id) : null,
        swipeId: String(existing._id),
        action: existing.action,
        idempotent: true,
        isNewMatch: false,
        quota,
      };
    }

    if (hasActiveCooldown && normalizedAction !== 'PASS') {
      throw new MatchingError(
        'Cannot LIKE during active 7-day PASS cooldown; undo PASS first',
        409,
        'PASS_COOLDOWN_ACTIVE'
      );
    }

    // Either LIKE -> SUPER_LIKE upgrade or expired PASS re-swipe
    await consumeDailySwipeQuota(fromUserObjId, { redis, now });

    const updated = await Swipe.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          action: normalizedAction,
          cooldownUntil,
          compatibilityScore,
        },
      },
      { new: true }
    ).lean();

    await invalidateOnSwipe({ eventId: eventObjId, userId: fromUserObjId }, redis);
    return finalizeAfterSwipe({
      swipeDoc: updated,
      eventObjId,
      fromUserObjId,
      normalizedType,
      targetObjId,
      captainId,
      normalizedAction,
      redis,
      now,
    });
  }

  // Fresh swipe path: consume daily quota first, then insert under unique index protection
  await consumeDailySwipeQuota(fromUserObjId, { redis, now });

  let swipeDoc = null;
  try {
    swipeDoc = await Swipe.create({
      eventId: eventObjId,
      fromUser: fromUserObjId,
      targetType: normalizedType,
      targetId: targetObjId,
      action: normalizedAction,
      compatibilityScore,
      cooldownUntil,
    });
  } catch (err) {
    if (err?.code === 11000) {
      // Simultaneous duplicate request race -> refund extra quota and return idempotent result
      await refundDailySwipeQuota(fromUserObjId, { redis, now });
      const winner = await Swipe.findOne({
        eventId: eventObjId,
        fromUser: fromUserObjId,
        targetType: normalizedType,
        targetId: targetObjId,
      }).lean();

      let existingMatch = null;
      if (winner && (winner.action === 'LIKE' || winner.action === 'SUPER_LIKE')) {
        const partnerId = normalizedType === 'TEAM' ? captainId : targetObjId;
        const pairKey = buildPairKey(
          fromUserObjId,
          partnerId,
          normalizedType,
          normalizedType === 'TEAM' ? targetObjId : null
        );
        existingMatch = await Match.findOne({ eventId: eventObjId, pairKey }).lean();
      }
      const quota = await getQuotaStatus(fromUserObjId, { redis, now });
      return {
        matched: Boolean(existingMatch),
        matchId: existingMatch ? String(existingMatch._id) : null,
        swipeId: winner ? String(winner._id) : null,
        action: winner?.action || normalizedAction,
        idempotent: true,
        isNewMatch: false,
        quota,
      };
    }
    await refundDailySwipeQuota(fromUserObjId, { redis, now });
    throw err;
  }

  await invalidateOnSwipe({ eventId: eventObjId, userId: fromUserObjId }, redis);

  return finalizeAfterSwipe({
    swipeDoc,
    eventObjId,
    fromUserObjId,
    normalizedType,
    targetObjId,
    captainId,
    normalizedAction,
    redis,
    now,
  });
}

async function finalizeAfterSwipe({
  swipeDoc,
  eventObjId,
  fromUserObjId,
  normalizedType,
  targetObjId,
  captainId,
  normalizedAction,
  redis,
  now,
}) {
  const quota = await getQuotaStatus(fromUserObjId, { redis, now });

  if (normalizedAction === 'PASS') {
    return {
      matched: false,
      matchId: null,
      swipeId: String(swipeDoc._id),
      action: normalizedAction,
      idempotent: false,
      isNewMatch: false,
      cooldownUntil: swipeDoc.cooldownUntil,
      quota,
    };
  }

  // Check reverse LIKE for mutual match
  let reverseLike = null;
  if (normalizedType === 'USER') {
    reverseLike = await Swipe.findOne({
      eventId: eventObjId,
      fromUser: targetObjId,
      targetType: 'USER',
      targetId: fromUserObjId,
      action: { $in: ['LIKE', 'SUPER_LIKE'] },
    })
      .select('_id')
      .lean();
  } else if (normalizedType === 'TEAM' && captainId) {
    // Team match occurs if the team's captain already liked this builder
    reverseLike = await Swipe.findOne({
      eventId: eventObjId,
      fromUser: captainId,
      targetType: 'USER',
      targetId: fromUserObjId,
      action: { $in: ['LIKE', 'SUPER_LIKE'] },
    })
      .select('_id')
      .lean();
  }

  if (!reverseLike) {
    return {
      matched: false,
      matchId: null,
      swipeId: String(swipeDoc._id),
      action: normalizedAction,
      idempotent: false,
      isNewMatch: false,
      quota,
    };
  }

  const partnerId = normalizedType === 'TEAM' ? captainId : targetObjId;
  const { match, isNewMatch } = await createMatchAtomically({
    eventId: eventObjId,
    userAId: fromUserObjId,
    userBId: partnerId,
    initiatorId: fromUserObjId,
    targetType: normalizedType,
    teamId: normalizedType === 'TEAM' ? targetObjId : null,
  });

  return {
    matched: true,
    matchId: String(match._id),
    match,
    swipeId: String(swipeDoc._id),
    action: normalizedAction,
    idempotent: false,
    isNewMatch,
    quota,
  };
}

/**
 * Undoes the user's most recent PASS swipe (enforcing 1 PASS undo per day).
 */
export async function undoLastPass(
  userId,
  { eventId = null } = {},
  { redis = getRedisClient(), now = new Date() } = {}
) {
  const userObjId = toObjectId(userId);
  const filter = {
    fromUser: userObjId,
    action: 'PASS',
  };
  if (eventId) {
    filter.eventId = toObjectId(eventId);
  }

  const lastPass = await Swipe.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!lastPass) {
    throw new MatchingError('No PASS swipe found to undo', 404, 'NO_PASS_TO_UNDO');
  }

  await consumeDailyUndoQuota(userObjId, { redis, now });

  const deleted = await Swipe.deleteOne({ _id: lastPass._id, action: 'PASS' });
  if (deleted.deletedCount === 0) {
    throw new MatchingError('Swipe was already undone', 409, 'ALREADY_UNDONE');
  }

  await Promise.all([
    invalidateOnUndo({ eventId: lastPass.eventId, userId: userObjId }, redis),
    DeckImpression.updateOne(
      {
        eventId: lastPass.eventId,
        viewerId: userObjId,
        targetType: lastPass.targetType,
        targetId: lastPass.targetId,
      },
      { $set: { shownCount: 0 } }
    ).catch(() => {}),
  ]);
  const quota = await getQuotaStatus(userObjId, { redis, now });

  return {
    undone: true,
    swipeId: String(lastPass._id),
    eventId: String(lastPass.eventId),
    targetType: lastPass.targetType,
    targetId: String(lastPass.targetId),
    quota,
  };
}
