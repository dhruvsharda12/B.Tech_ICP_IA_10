import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createTeamSchema = {
  body: z.object({
    eventId: objectId,
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional().default(''),
    maxSize: z.coerce.number().int().min(1).max(20).optional(),
    isRecruiting: z.boolean().optional().default(true),
    requiredSkills: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
    lookingForRoles: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  }),
};

export const updateTeamSchema = {
  params: z.object({ teamId: objectId }),
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    maxSize: z.coerce.number().int().min(1).max(20).optional(),
    isRecruiting: z.boolean().optional(),
    requiredSkills: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    lookingForRoles: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  }),
};

export const teamIdParamSchema = {
  params: z.object({ teamId: objectId }),
};

export const transferCaptainSchema = {
  params: z.object({ teamId: objectId }),
  body: z.object({
    newCaptainId: objectId,
  }),
};
