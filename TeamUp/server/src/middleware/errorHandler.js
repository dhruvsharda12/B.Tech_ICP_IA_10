import { ApiError, errorEnvelope } from '../shared/errors/ApiError.js';

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function notFoundHandler(_req, _res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Endpoint unavailable'));
}

export function createErrorMiddleware(reportError = () => {}) {
  // eslint-disable-next-line no-unused-vars
  return (error, _req, res, _next) => {
    let failure = error;
    if (error?.type === 'entity.parse.failed') {
      failure = new ApiError(400, 'INVALID_JSON', 'Malformed JSON');
    } else if (error?.type === 'entity.too.large') {
      failure = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Payload is too large');
    } else if (error?.code === 11000) {
      failure = new ApiError(409, 'CONFLICT', 'Resource already exists');
    }
    if (!(failure instanceof ApiError)) reportError(error);
    res.status(failure instanceof ApiError ? failure.status : 500).json(errorEnvelope(failure));
  };
}
