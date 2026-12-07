import mongoose from 'mongoose';
import { TEAM_ROLES } from '../../shared/constants/index.js';

const { Schema } = mongoose;

const participantSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  needs: { type: [String], enum: TEAM_ROLES, default: [] },
  mode: { type: String, enum: ['IN_PERSON', 'REMOTE', 'HYBRID'], default: 'HYBRID' },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

const joinRequestSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  needs: { type: [String], enum: TEAM_ROLES, default: [] },
  mode: { type: String, enum: ['IN_PERSON', 'REMOTE', 'HYBRID'], default: 'HYBRID' },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  requestedAt: { type: Date, default: Date.now },
  demoReviewAllowed: { type: Boolean, default: false },
  reviewedInDemo: { type: Boolean, default: false },
  reviewedAt: Date,
  reviewedBy: Schema.Types.ObjectId,
});

const eventSchema = new Schema({
  organiserId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  name: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, default: '', maxlength: 1000, trim: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  teamMin: { type: Number, min: 1, max: 10, default: 2 },
  teamMax: { type: Number, min: 1, max: 10, default: 4 },
  themes: { type: [String], default: [] },
  teamDeadline: { type: Date, required: true },
  location: { type: String, default: 'Hybrid', trim: true, maxlength: 120 },
  participants: { type: [participantSchema], default: [] },
  joinRequests: { type: [joinRequestSchema], default: [] },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

eventSchema.index({ 'participants.userId': 1 });
eventSchema.index({ organiserId: 1, createdAt: -1 });

export function registerEventModel(connection) {
  return connection.models.Event ?? connection.model('Event', eventSchema, 'events');
}
