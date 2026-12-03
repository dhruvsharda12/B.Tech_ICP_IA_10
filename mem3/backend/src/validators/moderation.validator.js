import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const eventIdParamSchema = {
  params: z.object({ eventId: objectId }),
};

export const approvalSchema = {
  params: z.object({ teamId: objectId }),
  body: z.object({
    approvalStatus: z.enum(['approved', 'rejected']),
    approvalNote: z.string().trim().max(300).optional().default(''),
  }),
};

export const eventLockSchema = {
  params: z.object({ eventId: objectId }),
  body: z.object({
    isLocked: z.boolean(),
    lockReason: z.string().trim().max(200).optional().default(''),
  }),
};

export const teamLockSchema = {
  params: z.object({ teamId: objectId }),
  body: z.object({
    isLocked: z.boolean(),
    lockReason: z.string().trim().max(200).optional().default(''),
  }),
};

export const moderateTeamSchema = {
  params: z.object({ teamId: objectId }),
  body: z.object({
    moderationStatus: z.enum(['active', 'flagged', 'disbanded']),
    moderationReason: z.string().trim().max(300).optional().default(''),
  }),
};

export const removeMemberParamSchema = {
  params: z.object({
    teamId: objectId,
    userId: objectId,
  }),
};

export const lockEventTeamsSchema = eventLockSchema;
export const adminLockTeamSchema = teamLockSchema;
export const adminModerateTeamSchema = moderateTeamSchema;
export const adminRemoveMemberSchema = removeMemberParamSchema;
