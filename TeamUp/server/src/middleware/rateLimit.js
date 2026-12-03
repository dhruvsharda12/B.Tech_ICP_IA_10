import { ApiError } from '../shared/errors/ApiError.js';

export function createRateLimiter({ limitFn, prefix, max, windowMs, keyBy }) {
  const buckets = new Map();

  return async (req, _res, next) => {
    const identifier = keyBy ? keyBy(req) : (req.identity?.id ?? req.ip ?? 'anonymous');
    const fullKey = `${prefix}:${identifier}`;
    if (limitFn) {
      await limitFn(fullKey, max, windowMs);
      return next();
    }
    const now = Date.now();
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const bucketKey = `${fullKey}:${windowStart}`;
    const current = (buckets.get(bucketKey) ?? 0) + 1;
    buckets.set(bucketKey, current);
    if (buckets.size > 5000) {
      for (const key of buckets.keys()) {
        const ts = Number(key.split(':').at(-1));
        if (ts < windowStart) buckets.delete(key);
      }
    }
    if (current > max) {
      return next(new ApiError(429, 'RATE_LIMITED', 'Too many requests, please try again later'));
    }
    return next();
  };
}
