import mongoose from 'mongoose';

const { Schema } = mongoose;

const matchSchema = new Schema({
  eventId: { type: Schema.Types.ObjectId, required: true, ref: 'Event' },
  users: { type: [Schema.Types.ObjectId], required: true },
  // Maintained in sync with users so Member 4's teamupDirectory.js queries work directly
  participants: { type: [Schema.Types.ObjectId], required: true },
  pairKey: { type: String, required: true, unique: true },
  status: { type: String, default: 'ACTIVE' },
  targetType: { type: String, default: 'USER' },
  lastMessageAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

matchSchema.index({ participants: 1, _id: -1 });
matchSchema.index({ eventId: 1, users: 1 });

export function registerMatchModel(connection) {
  return connection.models.Match ?? connection.model('Match', matchSchema, 'matches');
}
