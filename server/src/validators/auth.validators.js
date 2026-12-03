import { z } from "zod";

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
    username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
    password: z.string().min(8).max(72)
  })
});
export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    password: z.string().min(1).max(72)
  })
});
