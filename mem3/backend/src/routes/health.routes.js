import { Router } from 'express';
import mongoose from 'mongoose';
import { getTransactionReadinessStatus } from '../config/db.js';
import { getSocketServer } from '../socket/socketManager.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (_req, res) => {
  const txStatus = getTransactionReadinessStatus();
  const dbConnected = mongoose.connection.readyState === 1;

  res.status(dbConnected && txStatus.ready ? 200 : 503).json({
    success: dbConnected && txStatus.ready,
    module: 'teamup-member3-team-management',
    environment: env.NODE_ENV,
    database: {
      connected: dbConnected,
      topology: txStatus.topology,
      replicaSetName: txStatus.replicaSetName,
      transactionsReady: txStatus.ready,
      error: txStatus.error,
    },
    socketAttached: Boolean(getSocketServer()),
    timestamp: new Date().toISOString(),
  });
});

export default router;
