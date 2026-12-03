import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

let externalAuthMiddleware = null;

/**
 * Allows the main TeamUp application to plug in its existing JWT/session
 * authentication middleware without modifying Member 3 route files.
 */
export function setAuthMiddleware(middlewareFn) {
  if (typeof middlewareFn !== 'function') {
    throw new Error('setAuthMiddleware requires a valid Express middleware function.');
  }
  externalAuthMiddleware = middlewareFn;
}

export function resetAuthMiddleware() {
  externalAuthMiddleware = null;
}

/**
 * Standard JWT authentication middleware.
 * Normalizes req.user to { id, role, email, name } regardless of whether
 * the upstream token uses `id`, `_id`, or `userId`.
 */
export function authenticate(req, res, next) {
  if (externalAuthMiddleware) {
    return externalAuthMiddleware(req, res, next);
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Authentication required. Missing Bearer token.'));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new ApiError(401, 'Authentication required. Empty Bearer token.'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const id = decoded.id || decoded._id || decoded.userId || decoded.sub;

    if (!id || !decoded.role) {
      return next(new ApiError(401, 'Invalid token payload: missing user id or role.'));
    }

    req.user = {
      id: String(id),
      role: decoded.role,
      email: decoded.email || null,
      name: decoded.name || null,
    };

    return next();
  } catch (err) {
    return next(new ApiError(401, 'Invalid or expired authentication token.'));
  }
}
