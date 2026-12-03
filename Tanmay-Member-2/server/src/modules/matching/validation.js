import mongoose from 'mongoose';
import { MatchingError } from './errors.js';

const VALID_TARGET_TYPES = new Set(['USER', 'TEAM']);
const VALID_DECK_TARGET_TYPES = new Set(['USER', 'TEAM', 'ALL']);
const VALID_SWIPE_ACTIONS = new Set(['LIKE', 'PASS', 'SUPER_LIKE']);

function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export function validateEventIdParam(req, _res, next) {
  if (!isValidObjectId(req.params?.id)) {
    return next(
      new MatchingError('Invalid event ID parameter', 400, 'VALIDATION_ERROR', {
        field: 'params.id',
      })
    );
  }
  return next();
}

export function validateMatchIdParam(req, _res, next) {
  if (!isValidObjectId(req.params?.id)) {
    return next(
      new MatchingError('Invalid match ID parameter', 400, 'VALIDATION_ERROR', {
        field: 'params.id',
      })
    );
  }
  return next();
}

export function validateDeckQuery(req, _res, next) {
  const { limit, targetType } = req.query || {};

  if (limit !== undefined) {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return next(
        new MatchingError('Query limit must be an integer between 1 and 50', 400, 'VALIDATION_ERROR', {
          field: 'query.limit',
        })
      );
    }
  }

  if (targetType !== undefined && !VALID_DECK_TARGET_TYPES.has(String(targetType).toUpperCase())) {
    return next(
      new MatchingError('targetType must be USER, TEAM, or ALL', 400, 'VALIDATION_ERROR', {
        field: 'query.targetType',
      })
    );
  }

  return next();
}

export function validateSwipeBody(req, _res, next) {
  const { targetType = 'USER', targetId, action, compatibilityScore } = req.body || {};

  if (!VALID_TARGET_TYPES.has(String(targetType).toUpperCase())) {
    return next(
      new MatchingError('targetType must be USER or TEAM', 400, 'VALIDATION_ERROR', {
        field: 'body.targetType',
      })
    );
  }

  if (!isValidObjectId(String(targetId || ''))) {
    return next(
      new MatchingError('targetId must be a valid ObjectId', 400, 'VALIDATION_ERROR', {
        field: 'body.targetId',
      })
    );
  }

  if (!VALID_SWIPE_ACTIONS.has(String(action || '').toUpperCase())) {
    return next(
      new MatchingError('action must be LIKE, PASS, or SUPER_LIKE', 400, 'VALIDATION_ERROR', {
        field: 'body.action',
      })
    );
  }

  if (compatibilityScore !== undefined && compatibilityScore !== null) {
    const num = Number(compatibilityScore);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      return next(
        new MatchingError(
          'compatibilityScore must be a number between 0 and 100',
          400,
          'VALIDATION_ERROR',
          { field: 'body.compatibilityScore' }
        )
      );
    }
  }

  return next();
}

export function validateUndoBody(req, _res, next) {
  const { eventId } = req.body || {};
  if (eventId !== undefined && eventId !== null && !isValidObjectId(String(eventId))) {
    return next(
      new MatchingError('eventId must be a valid ObjectId', 400, 'VALIDATION_ERROR', {
        field: 'body.eventId',
      })
    );
  }
  return next();
}
