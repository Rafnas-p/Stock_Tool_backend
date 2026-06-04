import { Redis } from 'ioredis';
import { env } from '../config/env.js';

let client: Redis | null = null;

export function getRedis(): Redis | null {
  if (client) return client;
  try {
    client = new Redis(env.redisUrl, { maxRetriesPerRequest: null });
    return client;
  } catch {
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSec = 45): Promise<void> {
  const r = getRedis();
  if (!r) return;
  await r.set(key, JSON.stringify(value), 'EX', ttlSec);
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const r = getRedis();
  if (!r) return null;
  const raw = await r.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** BullMQ shares this connection in dev; scale out with dedicated Redis URLs in prod. */
export function bullConnection(): Redis {
  const r = getRedis();
  if (!r) throw new Error('Redis unavailable');
  return r;
}
