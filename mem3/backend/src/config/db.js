import mongoose from 'mongoose';
import { env } from './env.js';

let transactionReadiness = {
  checked: false,
  ready: false,
  topology: 'unknown',
  replicaSetName: null,
  error: null,
};

/**
 * Verifies that the connected MongoDB deployment supports multi-document
 * ACID transactions (i.e. running as a replica set or sharded cluster).
 * Never silently falls back to non-atomic operations.
 */
export async function checkTransactionReadiness() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error('Cannot check transaction readiness: MongoDB is not connected.');
  }

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  const isReplicaSet = Boolean(hello.setName);
  const isSharded = hello.msg === 'isdbgrid';

  if (isReplicaSet || isSharded) {
    transactionReadiness = {
      checked: true,
      ready: true,
      topology: isSharded ? 'sharded' : 'replicaSet',
      replicaSetName: hello.setName || null,
      error: null,
    };
    return transactionReadiness;
  }

  const actionError =
    'MongoDB is running as a standalone instance without replica-set support. ' +
    'Multi-document ACID transactions (required for atomic team creation and seat allocation) ' +
    'are unavailable. Please start MongoDB as a single-node replica set (e.g., mongod --replSet rs0 ' +
    'and run rs.initiate()). See README.md for exact Windows setup instructions.';

  transactionReadiness = {
    checked: true,
    ready: false,
    topology: 'standalone',
    replicaSetName: null,
    error: actionError,
  };

  if (env.REQUIRE_REPLICA_SET) {
    throw new Error(actionError);
  }

  return transactionReadiness;
}

export function getTransactionReadinessStatus() {
  return { ...transactionReadiness };
}

export async function connectDB(uri = env.MONGO_URI) {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  const readiness = await checkTransactionReadiness();
  return readiness;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
