import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createJoinRequestSchema = {
  body: z.object({
    teamId: objectId,
    message: z.string().trim().max(300).optional().default(''),
    proposedRole: z.string().trim().max(60).optional().default(''),
  }),
};

export const requestIdParamSchema = {
  params: z.object({ requestId: objectId }),
};

export const teamRequestParamSchema = {
  params: z.object({ teamId: objectId }),
};
