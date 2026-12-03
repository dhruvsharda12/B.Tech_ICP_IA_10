import { ApiError } from '../shared/errors/ApiError.js';

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.identity) {
      return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication required'));
    }
    if (!roles.includes(req.identity.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'Insufficient permissions for this action'));
    }
    if (req.identity.role === 'ORGANISER' && req.identity.isApproved === false) {
      return next(new ApiError(403, 'ORGANISER_PENDING_APPROVAL', 'Organiser account awaits admin approval'));
    }
    return next();
  };
}
