import { Redis } from '@upstash/redis';

let customRedisClient = null;
let cachedEnvRedisClient = undefined;

/**
 * Allows tests or application bootstrap to inject a custom/mock Redis client.
 * Pass `null` to reset back to environment-based Upstash configuration.
 */
export function setRedisClient(client) {
  customRedisClient = client;
}

/**
 * Returns an Upstash Redis REST client when configured, or `null` when unavailable.
 * Supports dependency injection for unit/integration testing without network calls.
 */
export function getRedisClient() {
  if (customRedisClient !== null) {
    return customRedisClient;
  }

  if (cachedEnvRedisClient !== undefined) {
    return cachedEnvRedisClient;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    cachedEnvRedisClient = null;
    return null;
  }

  cachedEnvRedisClient = new Redis({ url, token });
  return cachedEnvRedisClient;
}

export function resetCachedEnvRedisClient() {
  cachedEnvRedisClient = undefined;
}
