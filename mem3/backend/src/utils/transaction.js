import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

/**
 * Runs an operation inside a MongoDB ACID transaction.
 * Never silently falls back to non-atomic execution if transactions are unsupported.
 */
export async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const message = err?.message || '';
    const isUnsupportedTx =
      err?.code === 20 ||
      err?.codeName === 'IllegalOperation' ||
      message.includes('Transaction numbers are only allowed on a replica set member') ||
      message.includes('Sessions are not supported');

    if (isUnsupportedTx) {
      throw new ApiError(
        503,
        'MongoDB transactions are unavailable. Ensure MongoDB is running as a replica set (e.g., rs0).',
        { originalError: message }
      );
    }

    throw err;
  } finally {
    await session.endSession();
  }
}
