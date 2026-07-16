import Redis from "ioredis";
import { logger } from "./logger";

let redis: Redis | null = null;

/**
 * Returns a shared Redis client. Returns null if REDIS_URL is not set.
 * Callers should always handle the null case gracefully.
 */
export function getRedis(): Redis | null {
  if (redis) return redis;

  const url = process.env.REDIS_URL;
  if (!url) return null;

  redis = new Redis(url, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });

  redis.on("error", (err) => {
    logger.error({ err }, "Redis connection error");
  });

  redis.connect().catch(() => {
    // swallow — error event handles logging
  });

  return redis;
}

/**
 * Sliding-window rate limiter backed by Redis sorted sets.
 * Returns true if the request is allowed, false if rate-limited.
 *
 * Falls back to "allow all" if Redis is unavailable.
 */
export async function slidingWindowRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<boolean> {
  const client = getRedis();
  if (!client) return true; // no Redis → no rate limiting

  const now = Date.now();
  const windowStart = now - windowMs;
  const member = `${now}:${Math.random().toString(36).slice(2, 8)}`;

  try {
    const pipeline = client.pipeline();
    // Remove entries outside the window
    pipeline.zremrangebyscore(key, 0, windowStart);
    // Count remaining entries
    pipeline.zcard(key);
    // Add current request
    pipeline.zadd(key, now, member);
    // Set TTL so keys auto-expire
    pipeline.pexpire(key, windowMs);

    const results = await pipeline.exec();
    if (!results) return true;

    // zcard result is at index 1
    const count = (results[1]?.[1] as number) ?? 0;
    return count < maxRequests;
  } catch {
    // Redis failure → allow the request
    return true;
  }
}

/**
 * Cache-aside helper backed by Redis GET/SETEX.
 * Falls back to calling `fn()` directly if Redis is unavailable.
 *
 * @param key   Redis key
 * @param ttl   Time-to-live in seconds
 * @param fn    Function that produces the value on cache miss
 */
export async function cached<T>(
  key: string,
  ttl: number,
  fn: () => Promise<T>
): Promise<T> {
  const client = getRedis();
  if (!client) return fn();

  try {
    const raw = await client.get(key);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // cache read failed — fall through to fn()
  }

  const value = await fn();

  try {
    await client.setex(key, ttl, JSON.stringify(value));
  } catch {
    // cache write failed — non-fatal
  }

  return value;
}

/**
 * Invalidate one or more cache keys.
 * No-op if Redis is unavailable.
 */
export async function invalidateCache(...keys: string[]): Promise<void> {
  const client = getRedis();
  if (!client || keys.length === 0) return;

  try {
    await client.del(...keys);
  } catch {
    // non-fatal
  }
}
