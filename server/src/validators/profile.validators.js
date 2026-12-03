import { z } from "zod";

const roles = ["FRONTEND", "BACKEND", "FULLSTACK", "ML", "DESIGN", "MOBILE", "DEVOPS", "PITCH/PM"];
const availabilitySlots = ["WEEKDAY_MORNING", "WEEKDAY_EVE", "WEEKEND_DAY", "WEEKEND_EVE"];
const link = z.string().trim().url().or(z.literal("")).optional();

const skillsSchema = z.array(z.object({
  skillId: z.string().regex(/^[a-fA-F0-9]{24}$/),
  level: z.number().int().min(1).max(5)
})).max(50).superRefine((items, context) => {
  const ids = items.map((item) => item.skillId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "A skill can only be selected once" });
  }
});

export const updateProfileSchema = z.object({
  body: z.object({
    headline: z.string().trim().max(140).optional(),
    skills: skillsSchema.optional(),
    roles: z.array(z.enum(roles)).max(8).optional(),
    interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    availability: z.array(z.enum(availabilitySlots)).max(20).optional(),
    experienceLevel: z.number().int().min(1).max(4).optional(),
    college: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
    links: z.object({ github: link, linkedin: link, portfolio: link }).strict().optional(),
    whatToBuild: z.string().trim().max(500).optional()
  }).strict()
});
