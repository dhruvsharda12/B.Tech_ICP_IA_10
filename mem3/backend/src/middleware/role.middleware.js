import { ApiError } from '../utils/ApiError.js';

/**
 * Role-based authorization middleware.
 * Usage: requireRole('organiser', 'admin')
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Forbidden: requires one of roles [${allowedRoles.join(', ')}], got "${req.user.role}".`
        )
      );
    }

    return next();
  };
}
