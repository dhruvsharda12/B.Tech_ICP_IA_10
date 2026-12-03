import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MatchingError } from './errors.js';

/**
 * Lightweight HS256 JWT verification fallback if Member 1's auth middleware is not mounted yet.
 */
function verifyHs256Jwt(token, secret) {
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  if (expectedSig !== sigB64) return null;
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  if (payload.exp && Date.now() >= payload.exp * 1000) return null;
  return payload;
}

/**
 * Auth middleware compatible with Member 1's `req.user` injection, standard Bearer JWT,
 * and `x-user-id` header in non-production test/dev environments.
 */
export function requireAuth(req, res, next) {
  try {
    if (req.user && (req.user._id || req.user.id || req.user.userId)) {
      req.userId = String(req.user._id || req.user.id || req.user.userId);
      return next();
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const secret = process.env.JWT_SECRET;
      if (secret) {
        const decoded = verifyHs256Jwt(token, secret);
        if (decoded && (decoded.sub || decoded.id || decoded._id || decoded.userId)) {
          req.userId = String(decoded.sub || decoded.id || decoded._id || decoded.userId);
          req.user = decoded;
          return next();
        }
      }
    }

    const devHeaderUserId = req.headers['x-user-id'];
    if (
      process.env.NODE_ENV !== 'production' &&
      devHeaderUserId &&
      mongoose.Types.ObjectId.isValid(String(devHeaderUserId))
    ) {
      req.userId = String(devHeaderUserId);
      req.user = { _id: req.userId };
      return next();
    }

    return next(new MatchingError('Authentication required', 401, 'UNAUTHORIZED'));
  } catch {
    return next(new MatchingError('Invalid authentication token', 401, 'UNAUTHORIZED'));
  }
}
