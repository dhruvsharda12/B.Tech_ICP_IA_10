export class MatchingError extends Error {
  constructor(message, statusCode = 400, code = 'MATCHING_ERROR', details = null) {
    super(message);
    this.name = 'MatchingError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
