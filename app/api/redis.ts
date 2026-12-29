import { Redis } from '@upstash/redis';

const TIMEOUT_MS = 2000;

function readConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : undefined;
}

export const isRedisConfigured = () => Boolean(readConfig());

/** Commands fail, rather than hang, when the store does not answer in time. */
export function connectRedis({ retries = 2 } = {}): Redis | undefined {
  const config = readConfig();
  return config && new Redis({ ...config, retry: { retries }, signal: () => AbortSignal.timeout(TIMEOUT_MS) });
}

export const redisPrefix = (kind: string) => `thinkix:${process.env.VERCEL_ENV ?? 'local'}:${kind}`;
