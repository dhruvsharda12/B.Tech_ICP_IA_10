import { z } from 'zod';
import { idSchema, parse } from '../shared/utils/validation.js';

const allowedEvents = {
  MATCH_NEW: 'match:new',
  CHAT_MESSAGE: null,
  TEAM_INVITE: 'team:invite',
  INVITE_ACCEPTED: 'team:updated',
  INVITE_REJECTED: 'team:updated',
  TEAM_UPDATED: 'team:updated',
  ANNOUNCEMENT: null,
  EVENT_JOIN_REQUEST: null,
  EVENT_JOIN_APPROVED: null,
  EVENT_JOIN_REJECTED: null,
};

const text = z.string().trim().min(1).max(500);
const team = z.object({
  teamId: idSchema,
  teamName: z.string().trim().min(1).max(100).optional(),
  peerId: idSchema.optional(),
  message: text.optional(),
}).strict();
const invitation = team.extend({ inviteId: idSchema, peerId: idSchema });
const payloadRules = {
  MATCH_NEW: z.object({
    matchId: idSchema,
    user: z.object({
      id: idSchema,
      displayName: z.string().trim().min(1).max(100).optional(),
    }).strict(),
  }).strict(),
  CHAT_MESSAGE: z.object({ matchId: idSchema, messageId: idSchema, peerId: idSchema }).strict(),
  TEAM_INVITE: invitation,
  INVITE_ACCEPTED: invitation,
  INVITE_REJECTED: invitation,
  TEAM_UPDATED: team,
  ANNOUNCEMENT: z.object({ eventId: idSchema, message: text }).strict(),
  EVENT_JOIN_REQUEST: z.object({ eventId: idSchema, message: text }).strict(),
  EVENT_JOIN_APPROVED: z.object({ eventId: idSchema, message: text }).strict(),
  EVENT_JOIN_REJECTED: z.object({ eventId: idSchema, message: text }).strict(),
};

const publishInput = z.object({
  recipientId: idSchema,
  type: z.enum(Object.keys(allowedEvents)),
  dedupeKey: z.string().min(1).max(180),
  payload: z.record(z.string(), z.unknown()),
}).strict();

export function createEventPublisher(repository, deliver) {
  async function record(input, session) {
    const event = parse(publishInput, input);
    const payload = parse(payloadRules[event.type], event.payload);
    return repository.record({ ...event, payload }, session);
  }

  async function dispatch(notification) {
    const event = allowedEvents[notification.type];
    const envelope = { ...notification, eventId: notification.id };
    if (event) await deliver(notification.recipientId, event, {
      ...notification.payload, eventId: notification.id,
    });
    await deliver(notification.recipientId, 'notify', envelope);
  }

  async function publish(input) {
    const notification = await record(input);
    await dispatch(notification);
    return notification;
  }

  return { record, dispatch, publish };
}
