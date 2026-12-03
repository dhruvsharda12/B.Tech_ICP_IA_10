import mongoose from 'mongoose';

/**
 * Tracks how many times a candidate card was shown to a viewer without action
 * so deck re-ranking can penalize repeatedly ignored profiles (> 3 impressions).
 */
const deckImpressionSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    viewerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    targetType: {
      type: String,
      enum: ['USER', 'TEAM'],
      default: 'USER',
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    shownCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastShownAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'deckImpressions',
  }
);

deckImpressionSchema.index(
  { eventId: 1, viewerId: 1, targetType: 1, targetId: 1 },
  { unique: true, name: 'uniq_impression_viewer_target' }
);

export const DeckImpression =
  mongoose.models.DeckImpression || mongoose.model('DeckImpression', deckImpressionSchema);
