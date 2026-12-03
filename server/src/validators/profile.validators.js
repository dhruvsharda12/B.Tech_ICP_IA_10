import { z } from "zod";

const roles = ["FRONTEND", "BACKEND", "FULLSTACK", "ML", "DESIGN", "MOBILE", "DEVOPS", "PITCH/PM"];
const link = z.string().trim().url().or(z.literal("")).optional();

export const updateProfileSchema = z.object({
  body: z.object({
    headline: z.string().trim().max(140).optional(),
    skills: z.array(z.object({
      skillId: z.string().regex(/^[a-fA-F0-9]{24}$/),
      level: z.number().int().min(1).max(5)
    })).max(50).optional(),
    roles: z.array(z.enum(roles)).max(8).optional(),
    interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    availability: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    experienceLevel: z.number().int().min(1).max(4).optional(),
    college: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
    links: z.object({ github: link, linkedin: link, portfolio: link }).optional(),
    whatToBuild: z.string().trim().max(500).optional()
  }).strict()
});
