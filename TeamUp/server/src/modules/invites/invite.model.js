import mongoose from 'mongoose';
import { INVITE_KINDS, INVITE_STATUSES, TEAM_ROLES } from '../../shared/constants/index.js';

const { Schema } = mongoose;

const inviteSchema = new Schema({
  kind: { type: String, enum: INVITE_KINDS, required: true },
  teamId: { type: Schema.Types.ObjectId, required: true, ref: 'Team' },
  eventId: { type: Schema.Types.ObjectId, required: true, ref: 'Event' },
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  invitedBy: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  role: { type: String, enum: TEAM_ROLES, required: true },
  status: { type: String, enum: INVITE_STATUSES, default: 'PENDING' },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

inviteSchema.index({ teamId: 1, userId: 1, kind: 1, status: 1 });
inviteSchema.index({ userId: 1, status: 1, createdAt: -1 });

export function registerInviteModel(connection) {
  return connection.models.Invite ?? connection.model('Invite', inviteSchema, 'invites');
}
