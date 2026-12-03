import { z } from 'zod';
import { ApiError } from '../errors/ApiError.js';

export const idSchema = z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase());

export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, 'INVALID_PAYLOAD', 'Invalid request payload', result.error.issues.map(
      ({ path, message }) => ({ path: path.join('.'), message }),
    ));
  }
  return result.data;
}
