import { env } from "../config/env.js";

export function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: `Route ${req.method} ${req.originalUrl} not found` }
  });
}

export function errorHandler(error, req, res, next) {
  const statusCode = error.statusCode || 500;
  const code = error.code || "INTERNAL_SERVER_ERROR";
  if (statusCode >= 500) console.error(error);
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: statusCode >= 500 && env.NODE_ENV === "production"
        ? "Something went wrong"
        : error.message || "Something went wrong",
      ...(error.details ? { details: error.details } : {})
    }
  });
}
