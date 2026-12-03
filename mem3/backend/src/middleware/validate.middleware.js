import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err?.issues) {
        const details = err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new ApiError(400, 'Request validation failed.', details));
      }
      return next(err);
    }
  };
}
