import { ApiError } from '../shared/errors/ApiError.js';
import { parse } from '../shared/utils/validation.js';

export function sanitizeNoSql(value) {
  if (Array.isArray(value)) return value.map(sanitizeNoSql);
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizeNoSql(entry);
    }
    return clean;
  }
  return value;
}

export function validateBody(schema) {
  return (req, _res, next) => {
    req.body = parse(schema, sanitizeNoSql(req.body ?? {}));
    next();
  };
}

export function validateQuery(schema) {
  return (req, _res, next) => {
    req.validatedQuery = parse(schema, sanitizeNoSql(req.query ?? {}));
    next();
  };
}

export function validateParams(schema) {
  return (req, _res, next) => {
    const parsed = parse(schema, req.params ?? {});
    req.validatedParams = parsed;
    if (!parsed) throw new ApiError(400, 'INVALID_PARAMS', 'Invalid route parameters');
    next();
  };
}
