import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { AVAILABILITY_SLOTS, TEAM_ROLES } from '../../shared/constants/index.js';
import { idSchema } from '../../shared/utils/validation.js';

const skillEntrySchema = z.object({
  skillId: idSchema.optional(),
  name: z.string().trim().min(1).max(60),
  level: z.number().int().min(1).max(5),
}).strict();

const optionalUrl = z.string().trim().max(300).refine((val) => {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}, 'Enter a valid http/https URL').optional();

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(160).optional(),
  wantToBuild: z.string().trim().max(400).optional(),
  photoUrl: z.string().trim().max(3000000).optional(),
  skills: z.array(skillEntrySchema).max(20).optional(),
  roles: z.array(z.enum(TEAM_ROLES)).max(8).optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  availability: z.array(z.enum(AVAILABILITY_SLOTS)).max(7).optional(),
  experienceLevel: z.number().int().min(1).max(4).optional(),
  college: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  links: z.object({
    github: optionalUrl,
    linkedin: optionalUrl,
    portfolio: optionalUrl,
  }).strict().optional(),
}).strict();

const photoUploadSchema = z.object({
  image: z.string().min(10).max(4000000),
}).strict();

export function createProfileRoutes({ profileService, requireAuth, optionalAuth }) {
  const router = Router();

  router.get(
    '/profile/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await profileService.getMe(req.identity.id);
      res.json({ success: true, data: { user } });
    }),
  );

  router.put(
    '/profile/me',
    requireAuth,
    validateBody(updateProfileSchema),
    asyncHandler(async (req, res) => {
      const user = await profileService.updateMe(req.identity.id, req.body);
      res.json({ success: true, data: { user }, message: 'Profile updated' });
    }),
  );

  router.post(
    '/profile/me/photo',
    requireAuth,
    validateBody(photoUploadSchema),
    asyncHandler(async (req, res) => {
      const data = await profileService.uploadAvatar(req.identity.id, req.body.image);
      res.json({ success: true, data, message: 'Photo updated' });
    }),
  );

  router.get(
    '/profile/me/github-skills',
    requireAuth,
    asyncHandler(async (req, res) => {
      const username = String(req.query.username ?? '');
      const data = await profileService.importGithubSkills(username);
      res.json({ success: true, data });
    }),
  );

  router.get(
    '/users/:username',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const profile = await profileService.getPublicProfile(req.params.username, req.identity?.id);
      res.json({ success: true, data: { profile } });
    }),
  );

  return router;
}
