import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { ensureMatchingIndexes } from './modules/matching/models/ensureIndexes.js';

const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/teamup';

async function start() {
  await mongoose.connect(MONGO_URI);
  await ensureMatchingIndexes();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`TeamUp Matching server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
