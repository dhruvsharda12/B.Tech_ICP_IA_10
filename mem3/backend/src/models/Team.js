import mongoose from 'mongoose';
import { env } from '../config/env.js';
import {
  TEAM_APPROVAL_STATUS,
  TEAM_MODERATION_STATUS,
} from '../constants/statuses.js';

const teamSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.EVENT_MODEL_NAME,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    captainId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: env.USER_MODEL_NAME,
      required: true,
    },
    maxSize: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    currentSize: {
      type: Number,
      required: true,
      default: 1,
      min: 0,
    },
    isRecruiting: {
      type: Boolean,
      default: true,
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    lookingForRoles: {
      type: [String],
      default: [],
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    lockReason: {
      type: String,
      default: null,
    },
    approvalStatus: {
      type: String,
      enum: Object.values(TEAM_APPROVAL_STATUS),
      default: TEAM_APPROVAL_STATUS.PENDING,
    },
    approvalNote: {
      type: String,
      default: null,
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
    moderationStatus: {
      type: String,
      enum: Object.values(TEAM_MODERATION_STATUS),
      default: TEAM_MODERATION_STATUS.ACTIVE,
    },
    moderationReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'teams',
  }
);

// Unique team name per event among non-disbanded teams
teamSchema.index(
  { eventId: 1, name: 1 },
  {
    unique: true,
    partialFilterExpression: { moderationStatus: { $ne: TEAM_MODERATION_STATUS.DISBANDED } },
  }
);
teamSchema.index({ eventId: 1, isRecruiting: 1, isLocked: 1 });
teamSchema.index({ eventId: 1, approvalStatus: 1 });
teamSchema.index({ moderationStatus: 1 });

export const TeamModel = mongoose.models.Team || mongoose.model('Team', teamSchema);
