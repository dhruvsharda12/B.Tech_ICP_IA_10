import { z } from 'zod';
import { idSchema, parse } from './validation.js';
import { ApiError } from '../errors/ApiError.js';

const cursorSchema = z.tuple([z.iso.datetime(), idSchema]);
export const cursorInput = z.string().regex(/^[\w-]+$/).max(128).optional();
export const pageSize = z.coerce.number().int().min(1).max(100).default(30);

export function encodeCursor(row) {
  return Buffer.from(JSON.stringify([row.createdAt.toISOString(), String(row._id)])).toString('base64url');
}

export function decodeCursor(encoded) {
  if (!encoded) return null;
  try {
    const [date, id] = parse(cursorSchema, JSON.parse(Buffer.from(encoded, 'base64url').toString()));
    return { createdAt: new Date(date), _id: id };
  } catch {
    throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
  }
}

export function cursorFilter(cursor, direction) {
  if (!cursor) return {};
  const operator = direction === 'after' ? '$gt' : '$lt';
  return {
    $or: [
      { createdAt: { [operator]: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { [operator]: cursor._id } },
    ],
  };
}
