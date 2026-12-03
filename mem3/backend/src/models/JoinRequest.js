import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { JOIN_REQUEST_STATUS } from '../constants/statuses.js';

const joinRequestSchema = new mongoose.Schema(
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
    applicantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(JOIN_REQUEST_STATUS),
      default: JOIN_REQUEST_STATUS.PENDING,
      required: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    proposedRole: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'joinRequests',
  }
);

// Prevent duplicate pending join requests from the same user to the same team
joinRequestSchema.index(
  { teamId: 1, applicantId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: JOIN_REQUEST_STATUS.PENDING },
  }
);
joinRequestSchema.index({ applicantId: 1, status: 1 });

export const JoinRequestModel =
  mongoose.models.JoinRequest || mongoose.model('JoinRequest', joinRequestSchema);
