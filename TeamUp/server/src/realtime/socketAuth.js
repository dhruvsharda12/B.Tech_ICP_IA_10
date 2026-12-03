import jwt from 'jsonwebtoken';
import { ApiError } from '../shared/errors/ApiError.js';
import { idSchema } from '../shared/utils/validation.js';

export function createAccessAuth({ secret, issuer, audience, findAccount }) {
  async function recheck(identity) {
    if (identity.expiresAt <= Date.now()) {
      throw new ApiError(401, 'TOKEN_EXPIRED', 'Sign in again to continue');
    }
    const account = await findAccount(identity.id);
    if (!account) throw new ApiError(401, 'INVALID_ACCOUNT', 'Account unavailable');
    if (account.isBanned) throw new ApiError(403, 'ACCOUNT_BANNED', 'Account unavailable');
    if (account.role === 'ORGANISER' && !(account.organiserApproved ?? account.isApproved)) {
      throw new ApiError(403, 'ORGANISER_PENDING', 'Organiser account awaits admin approval');
    }
    if (identity.tokenVersion !== (account.tokenVersion ?? 0)) {
      throw new ApiError(401, 'SESSION_REVOKED', 'Sign in again to continue');
    }
    return identity;
  }

  async function authenticate(token) {
    let claims;
    try {
      if (typeof token !== 'string' || token.length > 8192) throw new Error();
      claims = jwt.verify(token, secret, { algorithms: ['HS256'], issuer, audience });
    } catch (error) {
      const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      throw new ApiError(401, code, 'A valid access token is required');
    }
    const result = idSchema.safeParse(claims?.sub);
    if (!result.success || !Number.isSafeInteger(claims.exp)) {
      throw new ApiError(401, 'INVALID_TOKEN', 'A valid access token is required');
    }
    return recheck({ id: result.data, expiresAt: claims.exp * 1000, tokenVersion: claims.tokenVersion ?? 0 });
  }

  return { authenticate, recheck };
}
