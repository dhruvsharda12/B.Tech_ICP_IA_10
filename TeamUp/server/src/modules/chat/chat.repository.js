import { cursorFilter } from '../../shared/utils/cursor.js';

const newestFirst = { createdAt: -1, _id: -1 };

function view(row) {
  return {
    id: String(row._id),
    matchId: String(row.matchId),
    from: String(row.from),
    text: row.text,
    clientId: row.clientId,
    readBy: row.readBy.map(String),
    createdAt: row.createdAt,
  };
}

export function createChatRepository(Message) {
  async function existing(matchId, from, clientId, session) {
    const row = await Message.findOne({ matchId, from, clientId }).session(session).lean();
    return row && view(row);
  }

  async function create(input, session) {
    const [row] = await Message.create([{ ...input, readBy: [input.from] }], { session });
    return view(row);
  }

  async function list(matchId, { before, after, limit }) {
    const direction = after ? 1 : -1;
    return Message.find({ matchId, ...cursorFilter(after ?? before, after ? 'after' : 'before') })
      .sort({ createdAt: direction, _id: direction }).limit(limit + 1).lean();
  }

  async function markRead(matchId, userId, upToMessageId, session) {
    const row = await Message.findOne({ matchId, _id: upToMessageId }).session(session).lean();
    if (!row) return null;
    const result = await Message.updateMany({
      matchId,
      from: { $ne: userId },
      readBy: { $ne: userId },
      $or: [
        { createdAt: { $lt: row.createdAt } },
        { createdAt: row.createdAt, _id: { $lte: row._id } },
      ],
    }, { $addToSet: { readBy: userId } }, { session });
    return { updatedCount: result.modifiedCount };
  }

  async function summary(matchId, userId) {
    const [last, unreadCount] = await Promise.all([
      Message.findOne({ matchId }).sort(newestFirst).lean(),
      Message.countDocuments({ matchId, from: { $ne: userId }, readBy: { $ne: userId } }),
    ]);
    return { lastMessage: last && view(last), unreadCount };
  }

  return {
    existing, create, list, markRead, summary, view,
    hasSent: (matchId, from, session) => Message.exists({ matchId, from }).session(session),
  };
}
