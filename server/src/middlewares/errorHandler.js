import { env } from "../config/env.js";

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: `Route ${req.method} ${req.originalUrl} not found` }
  });
}

export function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || (
    Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500
  );
  let code = error.code || "INTERNAL_SERVER_ERROR";
  let message = error.message || "Something went wrong";

  if (error.name === "MulterError") {
    statusCode = 400;
    code = error.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "UPLOAD_ERROR";
    message = error.code === "LIMIT_FILE_SIZE"
      ? "Profile photo must be 5 MB or smaller"
      : "Profile photo upload failed";
  } else if (error.type === "entity.parse.failed") {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Request body must contain valid JSON";
  } else if (error.name === "CastError") {
    statusCode = 400;
    code = "INVALID_IDENTIFIER";
    message = "The supplied identifier is invalid";
  } else if (error.name === "ValidationError") {
    statusCode = 400;
    code = "DOCUMENT_VALIDATION_ERROR";
    message = "The submitted data is invalid";
  } else if (error.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_RESOURCE";
    message = "A record with this unique value already exists";
  }

  if (statusCode >= 500) {
    console.error(error);
    if (env.NODE_ENV === "production") message = "Something went wrong";
  }

  res.status(statusCode).json({
    success: false,
    error: { code, message, ...(error.details ? { details: error.details } : {}) }
  });
}
