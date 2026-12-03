import mongoose from 'mongoose';
import { env } from '../../config/env.js';

/**
 * Integration stub for the main TeamUp Event model.
 * If the host TeamUp application already registered an Event model under
 * env.EVENT_MODEL_NAME, that existing model is reused without conflict.
 */
const eventStubSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    organiserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
    },
    minTeamSize: { type: Number, default: 2, min: 1 },
    maxTeamSize: { type: Number, default: 4, min: 1 },
    teamLockDeadline: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'published', 'ongoing', 'completed'],
      default: 'published',
    },
  },
  { timestamps: true, collection: 'events' }
);

export const EventModel =
  mongoose.models[env.EVENT_MODEL_NAME] ||
  mongoose.model(env.EVENT_MODEL_NAME, eventStubSchema);
