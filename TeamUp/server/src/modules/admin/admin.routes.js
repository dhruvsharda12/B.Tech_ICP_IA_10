import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireRole } from '../../middleware/role.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { ACCOUNT_ROLES, REPORT_STATUSES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const reportsQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

const updateReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  banReported: z.boolean().optional(),
}).strict();

const usersQuerySchema = z.object({
  role: z.enum(ACCOUNT_ROLES).optional(),
  search: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

const updateUserSchema = z.object({
  isBanned: z.boolean().optional(),
  isApproved: z.boolean().optional(),
}).strict();

const skillSchema = z.object({
  name: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(40),
  aliases: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
}).strict();

export function createAdminRoutes({ adminService, requireAuth }) {
  const router = Router();
  const guard = [requireAuth, requireRole('ADMIN')];

  router.get(
    '/admin/reports',
    ...guard,
    validateQuery(reportsQuerySchema),
    asyncHandler(async (req, res) => {
      const data = await adminService.listReports(req.validatedQuery);
      res.json({ success: true, data });
    }),
  );

  router.patch(
    '/admin/reports/:id',
    ...guard,
    validateBody(updateReportSchema),
    asyncHandler(async (req, res) => {
      const report = await adminService.updateReport(parse(idSchema, req.params.id), req.body);
      res.json({ success: true, data: { report } });
    }),
  );

  router.get(
    '/admin/users',
    ...guard,
    validateQuery(usersQuerySchema),
    asyncHandler(async (req, res) => {
      const data = await adminService.listUsers(req.validatedQuery);
      res.json({ success: true, data });
    }),
  );

  router.patch(
    '/admin/users/:id',
    ...guard,
    validateBody(updateUserSchema),
    asyncHandler(async (req, res) => {
      const user = await adminService.updateUser(
        parse(idSchema, req.params.id),
        req.identity.id,
        req.body,
      );
      res.json({ success: true, data: { user } });
    }),
  );

  router.post(
    '/admin/skills',
    ...guard,
    validateBody(skillSchema),
    asyncHandler(async (req, res) => {
      const skill = await adminService.createSkill(req.body);
      res.status(201).json({ success: true, data: { skill } });
    }),
  );

  router.patch(
    '/admin/skills/:id',
    ...guard,
    validateBody(skillSchema.partial()),
    asyncHandler(async (req, res) => {
      const skill = await adminService.updateSkill(parse(idSchema, req.params.id), req.body);
      res.json({ success: true, data: { skill } });
    }),
  );

  router.delete(
    '/admin/skills/:id',
    ...guard,
    asyncHandler(async (req, res) => {
      const data = await adminService.deleteSkill(parse(idSchema, req.params.id));
      res.json({ success: true, data });
    }),
  );

  return router;
}
