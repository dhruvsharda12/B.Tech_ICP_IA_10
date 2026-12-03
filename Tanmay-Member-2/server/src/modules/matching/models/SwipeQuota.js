import mongoose from 'mongoose';

/**
 * Database-backed daily quota tracker for swipes (100/day) and PASS undos (1/day).
 * Used alongside Redis atomic counters and as a controlled fallback when Redis is unavailable.
 */
const swipeQuotaSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    dateKey: {
      type: String, // YYYY-MM-DD (UTC)
      required: true,
    },
    swipeCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    undoCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: 'swipeQuotas',
  }
);

swipeQuotaSchema.index({ userId: 1, dateKey: 1 }, { unique: true, name: 'uniq_user_dateKey' });

export const SwipeQuota =
  mongoose.models.SwipeQuota || mongoose.model('SwipeQuota', swipeQuotaSchema);
