import { EventEmitter } from 'node:events';

/**
 * Decoupled integration bridge between Member 2 (Matching Engine) and Member 4 (Real-time & Chat).
 * Member 4 registers handlers via `registerRealtimeHooks({ onMatchNew, createChatConversation, getUnreadCounts })`
 * during app initialization without modifying Member 2's core matching logic.
 */
export const matchingEventBus = new EventEmitter();

let realtimeHooks = {
  onMatchNew: null,
  createChatConversation: null,
  getUnreadCounts: null,
};

export function registerRealtimeHooks(hooks = {}) {
  realtimeHooks = {
    ...realtimeHooks,
    ...hooks,
  };
}

export function resetRealtimeHooks() {
  realtimeHooks = {
    onMatchNew: null,
    createChatConversation: null,
    getUnreadCounts: null,
  };
}

/**
 * Ensures logical chat conversation creation and emits `match:new` to both matched users.
 * Called ONLY by the single request that won atomic Match creation.
 */
export async function dispatchNewMatchEvents(matchDoc) {
  let chatConversationId = matchDoc.chatConversationId;

  if (typeof realtimeHooks.createChatConversation === 'function') {
    const createdChat = await realtimeHooks.createChatConversation({
      matchId: String(matchDoc._id),
      eventId: String(matchDoc.eventId),
      users: matchDoc.users.map(String),
      teamId: matchDoc.teamId ? String(matchDoc.teamId) : null,
      chatConversationId,
    });
    if (createdChat?.conversationId) {
      chatConversationId = String(createdChat.conversationId);
    }
  }

  const payload = {
    event: 'match:new',
    matchId: String(matchDoc._id),
    eventId: String(matchDoc.eventId),
    users: matchDoc.users.map(String),
    targetType: matchDoc.targetType,
    teamId: matchDoc.teamId ? String(matchDoc.teamId) : null,
    compatibilityScore: matchDoc.compatibilityScore,
    reasons: matchDoc.reasons || [],
    chatConversationId,
    createdAt: matchDoc.createdAt || new Date(),
  };

  if (typeof realtimeHooks.onMatchNew === 'function') {
    await realtimeHooks.onMatchNew(payload);
  }

  matchingEventBus.emit('match:new', payload);
  return { chatConversationId, payload };
}

export async function fetchUnreadCountsForMatches(userId, matchIds = []) {
  if (typeof realtimeHooks.getUnreadCounts === 'function' && matchIds.length > 0) {
    try {
      return await realtimeHooks.getUnreadCounts(String(userId), matchIds.map(String));
    } catch {
      return {};
    }
  }
  return {};
}
