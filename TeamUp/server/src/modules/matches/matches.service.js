import mongoose from 'mongoose';
import { filterLanguage } from '../safety/contentPolicy.js';

const { ObjectId } = mongoose.Types;

export function createMatchesService({ Match, User, Event, safety, chat }) {
  async function listMatches(userId, { eventId, limit = 30 } = {}) {
    const uid = new ObjectId(userId);
    const excluded = safety?.excludedIds ? await safety.excludedIds(userId) : [];
    const excludedSet = new Set(excluded);

    const filter = { participants: uid };
    if (eventId) filter.eventId = new ObjectId(eventId);

    const matches = await Match.find(filter).sort({ lastMessageAt: -1, createdAt: -1 }).limit(limit).lean();
    const peerIds = [];
    const eventIds = [];

    for (const match of matches) {
      const peerId = (match.participants ?? []).map(String).find((id) => id !== userId);
      if (!peerId || excludedSet.has(peerId)) continue;
      peerIds.push(new ObjectId(peerId));
      if (match.eventId) eventIds.push(match.eventId);
    }

    const [peers, events] = await Promise.all([
      peerIds.length
        ? User.find({ _id: { $in: peerIds }, isBanned: { $ne: true } })
          .select('_id name displayName username photoUrl headline roles skills links')
          .lean()
        : Promise.resolve([]),
      eventIds.length
        ? Event.find({ _id: { $in: eventIds } }).select('_id name').lean()
        : Promise.resolve([]),
    ]);

    const peerMap = new Map(peers.map((p) => [String(p._id), p]));
    const eventMap = new Map(events.map((e) => [String(e._id), e]));

    const items = [];
    for (const match of matches) {
      const matchId = String(match._id);
      const peerId = (match.participants ?? []).map(String).find((id) => id !== userId);
      if (!peerId || excludedSet.has(peerId)) continue;
      const peer = peerMap.get(peerId);
      if (!peer) continue;

      let summary = { lastMessage: null, unreadCount: 0 };
      if (chat?.summary) {
        try {
          summary = await chat.summary(userId, matchId);
        } catch {
          continue;
        }
      }

      const event = match.eventId ? eventMap.get(String(match.eventId)) : null;
      items.push({
        matchId,
        eventId: match.eventId ? String(match.eventId) : null,
        eventName: event?.name ?? 'Hackathon',
        createdAt: match.createdAt,
        peer: {
          id: peerId,
          displayName: peer.displayName || peer.name,
          username: peer.username,
          photoUrl: peer.photoUrl ?? '',
          headline: filterLanguage(peer.headline ?? ''),
          roles: peer.roles ?? [],
          links: peer.links ?? {},
        },
        lastMessage: summary.lastMessage,
        unreadCount: summary.unreadCount,
      });
    }

    return { items };
  }

  return { listMatches };
}
