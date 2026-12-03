import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { MEMBERSHIP_ROLE, MEMBERSHIP_STATUS } from '../constants/statuses.js';

const membershipSchema = new mongoose.Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: Object.values(MEMBERSHIP_ROLE),
      default: MEMBERSHIP_ROLE.MEMBER,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUS),
      default: MEMBERSHIP_STATUS.ACTIVE,
      required: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'memberships',
  }
);

// Enforce ONE active team membership per user per event at the database level
membershipSchema.index(
  { eventId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: MEMBERSHIP_STATUS.ACTIVE },
  }
);
membershipSchema.index({ teamId: 1, status: 1 });

export const MembershipModel =
  mongoose.models.Membership || mongoose.model('Membership', membershipSchema);
