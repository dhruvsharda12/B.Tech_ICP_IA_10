import { ApiError } from '../../shared/errors/ApiError.js';

export function createSafetyRepository(connection, { Block, Report, Pair, Deck, Rate }) {
  const directions = (a, b) => [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }];

  async function isBlocked(a, b, session) {
    return Boolean(await Block.exists({ $or: directions(a, b) }).session(session ?? null));
  }

  async function excludedIds(userId) {
    const blocks = await Block.find({ $or: [{ blockerId: userId }, { blockedId: userId }] })
      .select('blockerId blockedId').lean();
    return [...new Set(blocks.map((block) =>
      String(block.blockerId) === userId ? String(block.blockedId) : String(block.blockerId)))];
  }

  async function ensureExists(Model, key, initial) {
    try {
      await Model.updateOne({ _id: key }, { $setOnInsert: initial }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }

  async function withPair(a, b, work) {
    const key = [a, b].sort().join(':');
    await ensureExists(Pair, key, { revision: 0 });
    return connection.transaction(async (session) => {
      await Pair.updateOne({ _id: key }, { $inc: { revision: 1 } }, { session });
      return work(session);
    });
  }

  async function block(blockerId, blockedId, session) {
    const result = await Block.updateOne({ blockerId, blockedId },
      { $setOnInsert: { blockerId, blockedId } }, { upsert: true, session });
    if (result.upsertedCount) {
      for (const id of [blockerId, blockedId].sort()) {
        await Deck.updateOne({ _id: id }, { $inc: { revision: 1 } }, { session });
      }
    }
    return Boolean(result.upsertedCount);
  }

  async function deckRevision(userId) {
    const row = await Deck.findById(userId).lean();
    return row?.revision ?? 0;
  }

  async function blockPair(actorId, targetId) {
    await Promise.all([actorId, targetId].map((id) => ensureExists(Deck, id, { revision: 0 })));
    return withPair(actorId, targetId, (session) => block(actorId, targetId, session));
  }

  async function limit(key, max, windowMs) {
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
    const filter = { _id: key + ':' + windowStart };
    const update = { $inc: { count: 1 } };
    let row;
    try {
      row = await Rate.findOneAndUpdate(filter,
        { ...update, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
        { upsert: true, new: true }).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      row = await Rate.findOneAndUpdate(filter, update, { new: true }).lean();
    }
    if (!row || row.count > max) throw new ApiError(429, 'RATE_LIMITED', 'Please try again later');
  }

  function findReport(reporterId, clientId) {
    return Report.findOne({ reporterId, clientId }).lean();
  }

  async function createReport(report) {
    if (!report.clientId) return Report.create(report);
    try {
      return await Report.findOneAndUpdate(
        { reporterId: report.reporterId, clientId: report.clientId },
        { $setOnInsert: report },
        { upsert: true, new: true },
      ).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      return findReport(report.reporterId, report.clientId);
    }
  }

  return {
    isBlocked, excludedIds, withPair, blockPair, deckRevision, limit,
    createReport, findReport,
  };
}
