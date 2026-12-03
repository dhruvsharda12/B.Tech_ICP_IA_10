import mongoose from 'mongoose';

const swipeSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ['USER', 'TEAM'],
      required: true,
      default: 'USER',
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    action: {
      type: String,
      enum: ['LIKE', 'PASS', 'SUPER_LIKE'],
      required: true,
    },
    compatibilityScore: {
      type: Number,
      default: null,
    },
    cooldownUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'swipes',
  }
);

// Required unique swipe index: prevents duplicate directional swipes per event & target
swipeSchema.index(
  { eventId: 1, fromUser: 1, targetType: 1, targetId: 1 },
  { unique: true, name: 'uniq_event_fromUser_target' }
);

// Supports reverse-LIKE lookup and active cooldown filtering
swipeSchema.index(
  { eventId: 1, targetType: 1, targetId: 1, action: 1 },
  { name: 'idx_reverse_like_lookup' }
);
swipeSchema.index(
  { eventId: 1, fromUser: 1, cooldownUntil: 1 },
  { name: 'idx_user_cooldown_lookup' }
);

export const Swipe = mongoose.models.Swipe || mongoose.model('Swipe', swipeSchema);
