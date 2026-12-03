import { cursorFilter } from '../../shared/utils/cursor.js';

function view(row) {
  return {
    id: String(row._id),
    recipientId: String(row.recipientId),
    type: row.type,
    payload: row.payload,
    readAt: row.readAt,
    createdAt: row.createdAt,
  };
}

export function createNotificationRepository(Notification, excludedIds) {
  async function record(input, session) {
    const key = { recipientId: input.recipientId, dedupeKey: input.dedupeKey };
    try {
      const row = await Notification.findOneAndUpdate(key, { $setOnInsert: input },
        { upsert: true, new: true, session }).lean();
      return view(row);
    } catch (error) {
      if (session || error.code !== 11000) throw error;
      const row = await Notification.findOne(key).lean();
      return view(row);
    }
  }

  async function visible(recipientId) {
    const excluded = await excludedIds(recipientId);
    return {
      recipientId,
      'payload.peerId': { $nin: excluded },
      'payload.user.id': { $nin: excluded },
    };
  }

  async function list(recipientId, { before, after, limit }) {
    const scope = await visible(recipientId);
    const direction = after ? 1 : -1;
    const rows = await Notification.find({ ...scope, ...cursorFilter(after ?? before, after ? 'after' : 'before') })
      .sort({ createdAt: direction, _id: direction }).limit(limit + 1).lean();
    const unreadCount = await Notification.countDocuments({ ...scope, readAt: null });
    return { rows, unreadCount, view };
  }

  async function markRead(recipientId, id) {
    const query = { ...(await visible(recipientId)), _id: id };
    await Notification.updateOne({ ...query, readAt: null }, { $set: { readAt: new Date() } });
    const row = await Notification.findOne(query).lean();
    return row && view(row);
  }

  async function markAllRead(recipientId) {
    const result = await Notification.updateMany(
      { ...(await visible(recipientId)), readAt: null }, { $set: { readAt: new Date() } },
    );
    return { updatedCount: result.modifiedCount };
  }

  return { record, list, markRead, markAllRead };
}
