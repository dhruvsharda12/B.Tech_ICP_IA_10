import mongoose from 'mongoose';
import { TEAM_ROLES, TEAM_STATUSES } from '../../shared/constants/index.js';

const { Schema } = mongoose;

const teamMemberSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  role: { type: String, enum: TEAM_ROLES, required: true },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

const teamSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, required: true, ref: 'Event' },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, default: '', maxlength: 400, trim: true },
  captainId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  members: { type: [teamMemberSchema], default: [] },
  maxSize: { type: Number, min: 2, max: 10, required: true },
  openRoles: { type: [String], enum: TEAM_ROLES, default: [] },
  status: { type: String, enum: TEAM_STATUSES, default: 'OPEN' },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

teamSchema.index({ eventId: 1, status: 1 });
teamSchema.index({ eventId: 1, 'members.userId': 1 }, { unique: true, partialFilterExpression: { 'members.userId': { $exists: true } } });

export function registerTeamModel(connection) {
  return connection.models.Team ?? connection.model('Team', teamSchema, 'teams');
}
