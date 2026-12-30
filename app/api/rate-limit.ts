import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import { redisPrefix } from './redis';

type LimitWindow = Parameters<typeof Ratelimit.fixedWindow>[1];

const blockedUntil = new Map<string, number>();

export const createLimit = (redis: Redis, kind: string, amount: number, window: LimitWindow) =>
  new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(amount, window),
    prefix: redisPrefix(`limit:${kind}`),
    ephemeralCache: blockedUntil,
    // The library lets requests through on its own timeout.
    timeout: 0,
  });

export function hashAddress(request: Request) {
  const address = request.headers.get('x-forwarded-for') ?? 'unknown';
  return createHash('sha256').update(address).digest('hex');
}

export const refuseUntil = (reset: number | Date, error: string, status = 429) =>
  new Response(error, {
    status,
    headers: { 'Retry-After': String(Math.max(1, Math.ceil((Number(reset) - Date.now()) / 1000))) },
  });
