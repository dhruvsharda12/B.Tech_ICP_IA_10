import mongoose from 'mongoose';
import { registerRealtimeModels } from '../modules/realtimeModels.js';

export async function connectMongo(uri) {
  const connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8000 }).asPromise();
  try {
    const models = registerRealtimeModels(connection);
    await Promise.all(Object.values(models).map((model) => model.init()));
    return { connection, models };
  } catch (error) {
    await connection.close();
    throw error;
  }
}
