/**
 * Centralized Socket.io event names for TeamUp Member 3 module.
 * Shared contract between Member 3 backend emitters and frontend listeners,
 * and compatible with the main TeamUp Socket.io server.
 */
export const SOCKET_EVENTS = Object.freeze({
  TEAM_INVITE_RECEIVED: 'team:invite_received',
  TEAM_INVITE_ACCEPTED: 'team:invite_accepted',
  TEAM_INVITE_DECLINED: 'team:invite_declined',
  TEAM_JOIN_REQUEST_RECEIVED: 'team:join_request_received',
  TEAM_JOIN_REQUEST_UPDATED: 'team:join_request_updated',
  TEAM_MEMBER_JOINED: 'team:member_joined',
  TEAM_MEMBER_LEFT: 'team:member_left',
  TEAM_CAPTAIN_TRANSFERRED: 'team:captain_transferred',
  TEAM_UPDATED: 'team:updated',
  TEAM_LOCKED: 'team:locked',
  NOTIFICATION_NEW: 'notification:new',
});

export const SOCKET_ROOMS = Object.freeze({
  user: (userId) => `user:${userId}`,
  team: (teamId) => `team:${teamId}`,
  event: (eventId) => `event:${eventId}`,
});
