import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { INVITE_EXPIRY_MS, INVITE_STATUS } from '../constants/statuses.js';

const inviteSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.EVENT_MODEL_NAME,
      required: true,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
    },
    inviteeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(INVITE_STATUS),
      default: INVITE_STATUS.PENDING,
      required: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    // Exactly 48 hours after creation
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + INVITE_EXPIRY_MS),
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'invites',
  }
);

// Prevent duplicate pending invites to the same user for the same team
inviteSchema.index(
  { teamId: 1, inviteeId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: INVITE_STATUS.PENDING },
  }
);
inviteSchema.index({ inviteeId: 1, status: 1, expiresAt: 1 });

export const InviteModel =
  mongoose.models.Invite || mongoose.model('Invite', inviteSchema);
