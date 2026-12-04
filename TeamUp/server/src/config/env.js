import { z } from 'zod';

const optionalText = z.string().trim().transform((value) => value || undefined).optional();
const normalizeRedisUrl = (value) => {
  const trimmed = typeof value === 'string' ? value.trim().replace(/^["']|["']$/g, '') : '';
  if (!trimmed) return undefined;
  if (/^rediss?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname) return `https://${parsed.hostname}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
};
const environment = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ISSUER: optionalText,
  JWT_AUDIENCE: optionalText,
  CLIENT_ORIGINS: z.string().transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.string().refine((origin) => {
      try {
        const url = new URL(origin);
        return ['https:', 'http:'].includes(url.protocol) && origin === url.origin;
      } catch {
        return false;
      }
    })).min(1)),
  UPSTASH_REDIS_REST_URL: z.string().optional().transform(normalizeRedisUrl).pipe(z.url({ protocol: /^https$/ }).optional()),
  UPSTASH_REDIS_REST_TOKEN: optionalText,
}).refine((env) => Boolean(env.UPSTASH_REDIS_REST_URL) === Boolean(env.UPSTASH_REDIS_REST_TOKEN),
  { path: ['UPSTASH_REDIS_REST_URL'], message: 'Set both Redis REST settings together' });

export function readEnv(source = process.env) {
  const result = environment.safeParse({
    ...source,
    MONGODB_URI: source.MONGODB_URI ?? source.MONGO_URI,
    JWT_ACCESS_SECRET: source.JWT_ACCESS_SECRET ?? source.JWT_SECRET,
    CLIENT_ORIGINS: source.CLIENT_ORIGINS ?? source.CLIENT_URL,
  });
  if (!result.success) {
    throw new Error('Invalid configuration: ' + result.error.issues.map(({ path }) => path.join('.')).join(', '));
  }
  return result.data;
}
