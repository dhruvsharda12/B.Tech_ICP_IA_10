import mongoose from 'mongoose';
import { SWIPE_ACTIONS, SWIPE_TARGET_TYPES } from '../../shared/constants/index.js';

const { Schema } = mongoose;

const swipeSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, required: true, ref: 'Event' },
  fromUser: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  targetType: { type: String, enum: SWIPE_TARGET_TYPES, required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  action: { type: String, enum: SWIPE_ACTIONS, required: true },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

swipeSchema.index({ eventId: 1, fromUser: 1, targetType: 1, targetId: 1 }, { unique: true });
swipeSchema.index({ eventId: 1, targetType: 1, targetId: 1, fromUser: 1, action: 1 });
swipeSchema.index({ fromUser: 1, action: 1, createdAt: -1 });

const impressionSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, required: true },
  viewerId: { type: Schema.Types.ObjectId, required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  count: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now },
}, { versionKey: false });

impressionSchema.index({ eventId: 1, viewerId: 1, targetId: 1 }, { unique: true });

export function registerSwipeModels(connection) {
  const Swipe = connection.models.Swipe ?? connection.model('Swipe', swipeSchema, 'swipes');
  const DeckImpression = connection.models.DeckImpression
    ?? connection.model('DeckImpression', impressionSchema, 'deck_impressions');
  return { Swipe, DeckImpression };
}
