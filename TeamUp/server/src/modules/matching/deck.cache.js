import { createHash, randomUUID } from 'node:crypto';
import { DEFAULT_DECK_CACHE_SECONDS } from '../../shared/constants/index.js';

export function buildDeckCacheKey({ eventId, userId, revision = 0, profileVersion = 0, filters = {} }) {
  const normalized = {
    role: filters.role ?? '',
    minSkill: filters.minSkill ?? '',
    availability: filters.availability ?? '',
    mode: filters.mode ?? '',
    includeCooldown: Boolean(filters.includeCooldown),
  };
  const filterHash = createHash('sha1').update(JSON.stringify(normalized)).digest('hex').slice(0, 12);
  return `deck:${eventId}:${userId}:r${revision}:p${profileVersion}:${filterHash}`;
}

export function createDeckCache(cacheClient, ttlSeconds = DEFAULT_DECK_CACHE_SECONDS) {
  async function versioned(params) {
    const revision = await cacheClient.get(`deck-generation:${params.eventId}:${params.userId}`);
    return { ...params, revision: `${params.revision ?? 0}:${revision ?? '0'}` };
  }
  return {
    async get(params) {
      const key = buildDeckCacheKey(await versioned(params));
      const raw = await cacheClient.get(key);
      if (!raw) return null;
      try {
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {
        return null;
      }
    },
    async set(params, items) {
      const key = buildDeckCacheKey(await versioned(params));
      await cacheClient.set(key, JSON.stringify(items), ttlSeconds);
    },
    async invalidate(params) {
      await cacheClient.set(`deck-generation:${params.eventId}:${params.userId}`, randomUUID(), ttlSeconds + 60);
    },
  };
}
