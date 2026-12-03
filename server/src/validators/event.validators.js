import { z } from "zod";
export const createEventSchema = z.object({
  body: z.object({
    name: z.string().trim().min(3).max(120),
    description: z.string().max(3000).optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    teamMin: z.number().int().min(2).default(2),
    teamMax: z.number().int().min(2).max(12).default(4),
    themes: z.array(z.string().trim().min(1)).max(20).default([]),
    teamDeadline: z.coerce.date()
  }).refine((v) => v.endAt > v.startAt, { message: "endAt must be after startAt" })
    .refine((v) => v.teamMax >= v.teamMin, { message: "teamMax must be >= teamMin" })
    .refine((v) => v.teamDeadline <= v.endAt, { message: "teamDeadline must be on or before endAt" })
});
export const updateNeedsSchema = z.object({
  body: z.object({ needs: z.array(z.enum(["FRONTEND","BACKEND","FULLSTACK","ML","DESIGN","MOBILE","DEVOPS","PITCH/PM"])).max(8) })
});
