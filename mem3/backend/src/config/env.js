import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGO_URI: z
    .string()
    .min(1, 'MONGO_URI is required')
    .default('mongodb://127.0.0.1:27017/teamup_member3?replicaSet=rs0'),
  REQUIRE_REPLICA_SET: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  ENABLE_DEV_AUTH: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ENABLE_STANDALONE_SOCKET: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  USER_MODEL_NAME: z.string().default('User'),
  EVENT_MODEL_NAME: z.string().default('Event'),
});

export function loadEnv(overrides = {}) {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const config = parsed.data;

  // Hard security invariant: dev auth must NEVER run in production
  if (config.NODE_ENV === 'production' && config.ENABLE_DEV_AUTH) {
    throw new Error(
      'SECURITY ERROR: ENABLE_DEV_AUTH=true is strictly forbidden when NODE_ENV=production.'
    );
  }

  if (config.NODE_ENV === 'production' && (!config.JWT_SECRET || config.JWT_SECRET.length < 32)) {
    throw new Error(
      'SECURITY ERROR: JWT_SECRET (minimum 32 characters) is required when NODE_ENV=production.'
    );
  }

  if (!config.JWT_SECRET) {
    config.JWT_SECRET = 'teamup-dev-only-jwt-secret-change-in-prod';
  }

  return Object.freeze(config);
}

export const env = loadEnv();
