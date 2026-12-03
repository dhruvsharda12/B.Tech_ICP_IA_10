import { Router } from 'express';
import { z } from 'zod';
import { ApiError, errorEnvelope } from '../shared/errors/ApiError.js';
import { cursorInput, decodeCursor, encodeCursor, pageSize } from '../shared/utils/cursor.js';
import { idSchema, parse } from '../shared/utils/validation.js';

const historyQuery = z.object({ before: cursorInput, after: cursorInput, limit: pageSize }).strict()
  .refine(({ before, after }) => !(before && after), 'Use a single pagination direction');
const overviewQuery = z.object({ before: idSchema.optional(), limit: pageSize }).strict();
const reportInput = z.object({
  reportedId: idSchema,
  clientId: z.string().regex(/^[\w-]{1,80}$/).optional(),
  reason: z.enum(['HARASSMENT', 'SPAM', 'INAPPROPRIATE_CONTENT', 'IMPERSONATION', 'OTHER']),
  details: z.string().trim().max(1000).optional(),
}).strict();
const blockInput = z.object({ blockedId: idSchema }).strict();
const success = (res, data, status = 200) => res.status(status).json({ success: true, data });

export function createRealtimeRoutes({ auth, chat, notifications, safety, reportError }) {
  const router = Router();
  async function requireSession(req, res, next) {
    const credential = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '');
    req.identity = await auth.authenticate(credential?.[1]);
    res.set('Cache-Control', 'no-store');
    next();
  }

  router.get('/matches/:id/messages', requireSession, async (req, res) => success(res, await chat.history(
    req.identity.id, parse(idSchema, req.params.id), parse(historyQuery, req.query),
  )));
  router.get('/chat/conversations', requireSession, async (req, res) => success(res, await chat.overview(
    req.identity.id, parse(overviewQuery, req.query),
  )));
  router.get('/chat/conversations/:id', requireSession, async (req, res) => success(res,
    await chat.conversation(req.identity.id, parse(idSchema, req.params.id))));
  router.post('/reports', requireSession, async (req, res) => success(res, await safety.report(
    req.identity.id, parse(reportInput, req.body),
  ), 201));
  router.post('/blocks', requireSession, async (req, res) => success(res, await safety.block(
    req.identity.id, parse(blockInput, req.body),
  )));
  router.get('/notifications', requireSession, async (req, res) => {
    const { before, after, limit } = parse(historyQuery, req.query);
    const result = await notifications.list(req.identity.id, {
      before: decodeCursor(before), after: decodeCursor(after), limit,
    });
    const page = result.rows.slice(0, limit);
    return success(res, {
      items: page.map(result.view),
      unreadCount: result.unreadCount,
      newestCursor: page.length ? encodeCursor(after ? page.at(-1) : page[0]) : null,
      nextCursor: result.rows.length > limit ? encodeCursor(page.at(-1)) : null,
    });
  });
  router.patch('/notifications/read-all', requireSession, async (req, res) => success(res,
    await notifications.markAllRead(req.identity.id)));
  router.patch('/notifications/:id/read', requireSession, async (req, res) => {
    const row = await notifications.markRead(req.identity.id, parse(idSchema, req.params.id));
    if (!row) throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification unavailable');
    return success(res, row);
  });

  // Keep this module's status codes and sanitized error envelope when mounted in the shared app.
  // eslint-disable-next-line no-unused-vars
  router.use((error, _req, res, _next) => {
    if (!(error instanceof ApiError)) reportError(error);
    res.status(error instanceof ApiError ? error.status : 500).json(errorEnvelope(error));
  });

  return router;
}
