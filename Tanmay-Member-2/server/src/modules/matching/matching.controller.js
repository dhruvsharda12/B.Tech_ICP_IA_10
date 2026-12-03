import { getCachedDeck } from './cache.service.js';
import { getMatchById, getMatchesForUser, getMatchingStatsForUser } from './match.service.js';
import { getQuotaStatus } from './quota.service.js';
import { recordSwipe, undoLastPass } from './swipe.service.js';

export async function getEventDeckController(req, res, next) {
  try {
    const { id: eventId } = req.params;
    const viewerId = req.userId;

    const [deck, quota] = await Promise.all([
      getCachedDeck(eventId, viewerId, req.query, { recordImpressions: true }),
      getQuotaStatus(viewerId),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        items: deck.items,
        nextCursor: deck.nextCursor,
        hasMore: deck.hasMore,
        totalRanked: deck.totalRanked,
        cacheStatus: deck.cacheStatus,
        quota,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createSwipeController(req, res, next) {
  try {
    const { id: eventId } = req.params;
    const fromUser = req.userId;
    const { targetType = 'USER', targetId, action, compatibilityScore = null } = req.body || {};

    const result = await recordSwipe({
      eventId,
      fromUser,
      targetType,
      targetId,
      action,
      compatibilityScore,
    });

    const statusCode = result.idempotent ? 200 : 201;
    return res.status(statusCode).json({
      success: true,
      data: {
        matched: result.matched,
        matchId: result.matchId,
        match: result.match || null,
        swipeId: result.swipeId,
        action: result.action,
        idempotent: result.idempotent,
        quota: result.quota,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function undoSwipeController(req, res, next) {
  try {
    const userId = req.userId;
    const { eventId = null } = req.body || {};

    const result = await undoLastPass(userId, { eventId });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listMatchesController(req, res, next) {
  try {
    const userId = req.userId;
    const { eventId, status } = req.query || {};

    const result = await getMatchesForUser(userId, { eventId, status });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMatchByIdController(req, res, next) {
  try {
    const userId = req.userId;
    const { id: matchId } = req.params;

    const match = await getMatchById(matchId, userId);
    return res.status(200).json({
      success: true,
      data: { match },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMatchingStatsController(req, res, next) {
  try {
    const userId = req.userId;
    const { id: eventId } = req.params;

    const [stats, quota] = await Promise.all([
      getMatchingStatsForUser(eventId, userId),
      getQuotaStatus(userId),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ...stats,
        quota,
      },
    });
  } catch (err) {
    return next(err);
  }
}
