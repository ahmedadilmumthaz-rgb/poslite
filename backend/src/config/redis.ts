// BoliFlow API — Shared Redis Client
// Optional at runtime: when REDIS_URL is unset/unreachable callers fall back
// to in-memory behaviour instead of failing requests.

import Redis from 'ioredis';

let client: Redis | null = null;

export function getRedisClient(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  if (!client) {
    client = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1000)),
    });
    // Prevent unhandled 'error' events from crashing the process; callers
    // detect availability via status()/ping().
    client.on('error', () => {});
  }
  return client;
}

function waitForReady(redis: Redis, timeoutMs: number): Promise<void> {
  if (redis.status === 'ready') return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      redis.off('ready', onReady);
      reject(new Error('Redis connection timeout'));
    }, timeoutMs);
    const onReady = () => {
      clearTimeout(timer);
      resolve();
    };
    redis.once('ready', onReady);
  });
}

async function ensureConnected(redis: Redis, timeoutMs: number): Promise<void> {
  const attempt = (async () => {
    if (redis.status === 'wait' || redis.status === 'end') {
      await redis.connect();
    }
    await waitForReady(redis, timeoutMs);
  })().catch(() => {});

  await Promise.race([
    attempt,
    new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error('Redis connection timeout')), timeoutMs + 500)
    ),
  ]);
}

export async function connectRedis(timeoutMs = 2000): Promise<Redis | null> {
  const redis = getRedisClient();
  if (!redis) return null;

  try {
    await ensureConnected(redis, timeoutMs);
  } catch {
    return null;
  }
  return redis.status === 'ready' ? redis : null;
}

export async function pingRedis(): Promise<{ ok: boolean; latency?: number; error?: string }> {
  const redis = getRedisClient();
  if (!redis) return { ok: false, error: 'REDIS_URL not configured' };

  const start = Date.now();
  try {
    await ensureConnected(redis, 2000);
    if (redis.status !== 'ready') {
      return { ok: false, error: 'Redis unreachable' };
    }
    await redis.ping();
    return { ok: true, latency: Date.now() - start };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Redis unreachable' };
  }
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit().catch(() => {});
    client = null;
  }
}
