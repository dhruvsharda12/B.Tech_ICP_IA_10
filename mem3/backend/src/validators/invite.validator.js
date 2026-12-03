import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const sendInviteSchema = {
  body: z.object({
    teamId: objectId,
    inviteeId: objectId.optional(),
    inviteeEmail: z.string().email().optional(),
    message: z.string().trim().max(300).optional().default(''),
  }).refine((data) => Boolean(data.inviteeId || data.inviteeEmail), {
    message: 'Either inviteeId or inviteeEmail is required.',
  }),
};

export const inviteIdParamSchema = {
  params: z.object({ inviteId: objectId }),
};

export const teamInviteParamSchema = {
  params: z.object({ teamId: objectId }),
};
