const DEFAULT_TTL_SECONDS = 600;

function createMemoryCache() {
  const store = new Map();

  function sweep(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      store.delete(key);
      return null;
    }
    return entry;
  }

  return {
    provider: 'memory',
    async get(key) {
      const entry = sweep(key);
      return entry ? entry.value : null;
    },
    async set(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      store.set(key, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 });
      return true;
    },
    async del(key) {
      store.delete(key);
      return true;
    },
    async clear() {
      store.clear();
    },
  };
}

export function createCacheClient({ url, token } = {}) {
  const fallback = createMemoryCache();
  if (!url || !token) return fallback;

  const base = url.replace(/\/$/, '');

  async function command(parts) {
    try {
      const response = await fetch(base, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(parts),
      });
      if (!response.ok) return undefined;
      const body = await response.json();
      return body?.result;
    } catch {
      return undefined;
    }
  }

  return {
    provider: 'upstash',
    async get(key) {
      const remote = await command(['GET', key]);
      if (remote !== undefined) return remote;
      return fallback.get(key);
    },
    async set(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      const remote = await command(['SET', key, serialized, 'EX', String(ttlSeconds)]);
      await fallback.set(key, serialized, ttlSeconds);
      return remote !== undefined;
    },
    async del(key) {
      await fallback.del(key);
      const remote = await command(['DEL', key]);
      return remote !== undefined;
    },
    async clear() {
      await fallback.clear();
    },
  };
}
