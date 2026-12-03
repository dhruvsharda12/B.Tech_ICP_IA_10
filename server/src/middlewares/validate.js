import { ApiError } from "../utils/apiError.js";

export const validate = (schema) => (req, res, next) => {
  const parsed = schema.safeParse({ body: req.body, params: req.params, query: req.query });
  if (!parsed.success) {
    return next(new ApiError(400, "VALIDATION_ERROR", "Request validation failed", parsed.error.issues));
  }
  req.validated = parsed.data;
  next();
};
