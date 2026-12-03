import mongoose from 'mongoose';

const { Schema } = mongoose;
const objectId = Schema.Types.ObjectId;
const requiredId = { type: objectId, required: true };
const created = { type: Date, default: Date.now, immutable: true };
const options = { versionKey: false };

export function registerRealtimeModels(connection) {
  const message = new Schema({
    matchId: requiredId,
    from: requiredId,
    text: { type: String, required: true, maxlength: 2000 },
    clientId: { type: String, required: true, maxlength: 80 },
    readBy: [objectId],
    createdAt: created,
  }, options);
  message.index({ matchId: 1, createdAt: -1, _id: -1 });
  message.index({ matchId: 1, from: 1, clientId: 1 }, { unique: true });

  const notification = new Schema({
    recipientId: requiredId,
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    dedupeKey: { type: String, required: true },
    readAt: { type: Date, default: null },
    createdAt: created,
  }, options);
  notification.index({ recipientId: 1, dedupeKey: 1 }, { unique: true });
  notification.index({ recipientId: 1, createdAt: -1, _id: -1 });
  notification.index({ recipientId: 1, readAt: 1 });

  const block = new Schema({
    blockerId: requiredId,
    blockedId: requiredId,
    createdAt: created,
  }, options);
  block.index({ blockerId: 1, blockedId: 1 }, { unique: true });
  block.index({ blockedId: 1, blockerId: 1 });

  const report = new Schema({
    reporterId: requiredId,
    reportedId: requiredId,
    clientId: { type: String, maxlength: 80 },
    reason: { type: String, required: true },
    details: { type: String, maxlength: 1000 },
    status: { type: String, enum: ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'], default: 'OPEN' },
    createdAt: created,
  }, options);
  report.index({ status: 1, createdAt: -1 });
  report.index({ reporterId: 1, clientId: 1 }, {
    unique: true, partialFilterExpression: { clientId: { $type: 'string' } },
  });

  const pair = new Schema({ _id: String, revision: { type: Number, default: 0 } }, options);
  const deck = new Schema({ _id: objectId, revision: { type: Number, default: 0 } }, options);
  const rate = new Schema({ _id: String, count: Number, expiresAt: Date }, options);
  rate.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

  return {
    Message: connection.model('RealtimeMessage', message, 'messages'),
    Notification: connection.model('RealtimeNotification', notification, 'notifications'),
    Block: connection.model('RealtimeBlock', block, 'blocks'),
    Report: connection.model('RealtimeReport', report, 'reports'),
    Pair: connection.model('RealtimePair', pair, 'realtime_pair_guards'),
    Deck: connection.model('DeckRevision', deck, 'deck_revisions'),
    Rate: connection.model('RealtimeRateLimit', rate, 'realtime_rate_limits'),
  };
}
