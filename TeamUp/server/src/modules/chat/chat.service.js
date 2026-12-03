import { ApiError } from '../../shared/errors/ApiError.js';
import { decodeCursor, encodeCursor } from '../../shared/utils/cursor.js';
import { enforceMessagePolicy, filterLanguage } from '../safety/contentPolicy.js';

const unavailable = () => new ApiError(404, 'MATCH_UNAVAILABLE', 'Conversation unavailable');

export function createChatService({ directory, safety, repository, publisher, isOnline }) {
  async function authorize(userId, matchId, session) {
    const match = await directory.findMatch(matchId, session);
    if (match?.participants.length !== 2 || !match.participants.includes(userId)) throw unavailable();
    const peerId = match.participants.find((id) => id !== userId);
    if (!peerId) throw unavailable();

    const self = await directory.findAccount(userId, session);
    const peer = await directory.findAccount(peerId, session);
    if (!self || self.isBanned || !peer || peer.isBanned || await safety.isBlocked(userId, peerId, session)) {
      throw unavailable();
    }
    return peerId;
  }

  async function inConversation(userId, matchId, callback) {
    const peerId = await authorize(userId, matchId);
    return safety.withPair(userId, peerId, async (session) => {
      const currentPeer = await authorize(userId, matchId, session);
      if (currentPeer !== peerId) throw unavailable();
      return callback(peerId, session);
    });
  }

  async function send(userId, { matchId, text, clientId }) {
    await safety.limit('message:' + userId, 40, 60 * 1000);
    return inConversation(userId, matchId, async (peerId, session) => {
      const prior = await repository.existing(matchId, userId, clientId, session);
      if (prior) return { message: prior, duplicate: true };

      const first = !(await repository.hasSent(matchId, userId, session));
      const filtered = enforceMessagePolicy(text, first).trim();
      if (!filtered) throw new ApiError(400, 'EMPTY_MESSAGE', 'Enter a message');
      if (filtered.length > 2000) throw new ApiError(400, 'INVALID_PAYLOAD', 'Message is too long');
      const message = await repository.create({ matchId, from: userId, text: filtered, clientId }, session);
      const notification = await publisher.record({
        recipientId: peerId,
        type: 'CHAT_MESSAGE',
        dedupeKey: 'chat:' + message.id,
        payload: { matchId, messageId: message.id, peerId: userId },
      }, session);
      return { message, duplicate: false, notification };
    });
  }

  async function history(userId, matchId, { before, after, limit }) {
    await authorize(userId, matchId);
    const rows = await repository.list(matchId, { before: decodeCursor(before), after: decodeCursor(after), limit });
    const page = rows.slice(0, limit);
    return {
      items: page.map(repository.view),
      newestCursor: page.length ? encodeCursor(after ? page.at(-1) : page[0]) : null,
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
    };
  }

  async function read(userId, { matchId, upToMessageId }) {
    await safety.limit('read:' + userId, 120, 60 * 1000);
    return inConversation(userId, matchId, async (_peerId, session) => {
      const result = await repository.markRead(matchId, userId, upToMessageId, session);
      if (!result) throw new ApiError(404, 'MESSAGE_NOT_FOUND', 'Message unavailable');
      return result;
    });
  }

  async function conversation(userId, matchId) {
    const peer = await authorize(userId, matchId);
    const [profile, summary] = await Promise.all([directory.peek(peer), repository.summary(matchId, userId)]);
    return {
      matchId,
      peer: { ...profile, headline: filterLanguage(profile.headline), online: isOnline(peer) },
      ...summary,
    };
  }

  async function overview(userId, { before, limit }) {
    const matches = await directory.listMatches(userId, { before, limit: limit + 1 });
    const page = matches.slice(0, limit);
    const items = (await Promise.all(page.map(async (match) => {
      try {
        return await conversation(userId, match.id);
      } catch (error) {
        if (error.code === 'MATCH_UNAVAILABLE') return null;
        throw error;
      }
    }))).filter(Boolean);
    return { items, nextCursor: matches.length > limit ? page.at(-1).id : null };
  }

  return { authorize, history, send, read, overview, conversation, summary: async (userId, matchId) => {
    await authorize(userId, matchId);
    return repository.summary(matchId, userId);
  } };
}
