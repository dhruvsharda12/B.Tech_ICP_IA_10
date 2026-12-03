import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    // Canonical sorted key: e.g. "<minUserId>:<maxUserId>" or "TEAM:<teamId>:<userId>"
    pairKey: {
      type: String,
      required: true,
    },
    targetType: {
      type: String,
      enum: ['USER', 'TEAM'],
      default: 'USER',
    },
    users: {
      type: [mongoose.Schema.Types.ObjectId],
      required: true,
      index: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    initiatorId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    compatibilityScore: {
      type: Number,
      default: 0,
    },
    scoreBreakdown: {
      complementarity: { type: Number, default: 0 },
      interests: { type: Number, default: 0 },
      availability: { type: Number, default: 0 },
      experience: { type: Number, default: 0 },
      proximity: { type: Number, default: 0 },
    },
    reasons: {
      type: [String],
      default: [],
    },
    chatConversationId: {
      type: String,
      default: null,
    },
    notificationDispatched: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'ARCHIVED', 'BLOCKED'],
      default: 'ACTIVE',
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'matches',
  }
);

// Required unique match index: guarantees at most one match per pair per hackathon
matchSchema.index(
  { eventId: 1, pairKey: 1 },
  { unique: true, name: 'uniq_event_pairKey' }
);
matchSchema.index({ users: 1, eventId: 1, updatedAt: -1 }, { name: 'idx_user_matches' });

/**
 * Generates a canonical deterministic pairKey from two IDs (order-independent).
 */
export function buildPairKey(idA, idB, targetType = 'USER', teamId = null) {
  if (targetType === 'TEAM' && teamId) {
    const sorted = [String(idA), String(idB)].sort();
    return `TEAM:${String(teamId)}:${sorted[0]}:${sorted[1]}`;
  }
  const [first, second] = [String(idA), String(idB)].sort();
  return `${first}:${second}`;
}

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
