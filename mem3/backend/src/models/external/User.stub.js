import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { ALL_ROLES, ROLES } from '../../constants/roles.js';

/**
 * Integration stub for the main TeamUp User model.
 * If the host TeamUp application already registered a User model under
 * env.USER_MODEL_NAME, that existing model is reused without conflict.
 */
const userStubSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, enum: ALL_ROLES, default: ROLES.PARTICIPANT },
    skills: { type: [String], default: [] },
    avatarUrl: { type: String, default: '' },
  },
  { timestamps: true, collection: 'users' }
);

export const UserModel =
  mongoose.models[env.USER_MODEL_NAME] ||
  mongoose.model(env.USER_MODEL_NAME, userStubSchema);
