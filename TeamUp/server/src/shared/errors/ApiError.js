export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorEnvelope(error) {
  const known = error instanceof ApiError;
  return {
    success: false,
    error: {
      code: known ? error.code : 'INTERNAL_ERROR',
      message: known ? error.message : 'Unexpected server error',
      details: known ? error.details : [],
    },
  };
}
