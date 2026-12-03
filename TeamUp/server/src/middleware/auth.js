import { ApiError } from '../shared/errors/ApiError.js';

export function extractBearer(req) {
  const header = req.get('authorization') ?? '';
  const match = /^Bearer (\S+)$/i.exec(header);
  return match?.[1];
}

export function createRequireAuth({ auth, findUserById }) {
  return async (req, res, next) => {
    const token = extractBearer(req);
    const identity = await auth.authenticate(token);
    if (findUserById) {
      const account = await findUserById(identity.id);
      if (!account) throw new ApiError(401, 'INVALID_ACCOUNT', 'Account unavailable');
      if (account.isBanned) throw new ApiError(403, 'ACCOUNT_BANNED', 'Account unavailable');
      req.identity = {
        ...identity,
        role: account.role,
        isApproved: account.isApproved !== false,
        email: account.email,
        username: account.username,
        name: account.name || account.displayName,
      };
    } else {
      req.identity = identity;
    }
    res.set('Cache-Control', 'no-store');
    next();
  };
}

export function createOptionalAuth({ auth, findUserById }) {
  return async (req, _res, next) => {
    const token = extractBearer(req);
    if (!token) return next();
    try {
      const identity = await auth.authenticate(token);
      if (findUserById) {
        const account = await findUserById(identity.id);
        if (account && !account.isBanned) {
          req.identity = {
            ...identity,
            role: account.role,
            isApproved: account.isApproved !== false,
            username: account.username,
          };
        }
      } else {
        req.identity = identity;
      }
    } catch {
      req.identity = undefined;
    }
    return next();
  };
}
