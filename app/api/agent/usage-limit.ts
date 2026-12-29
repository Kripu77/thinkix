import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const VISITOR_REQUESTS = 60;
const VISITOR_WINDOW = '10 m';
const SITE_REQUESTS = 1000;
const SITE_WINDOW = '1 d';
const STORE_TIMEOUT_MS = 2000;

// Only remembers who is already over a limit, so a flood does not reach the store. The counts live there.
const blockedUntil = new Map<string, number>();

const refuse = (status: number, error: string, headers?: HeadersInit) => new Response(error, { status, headers });

function readStoreConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : undefined;
}

const isLimitRequired = () => process.env.NODE_ENV === 'production';

export const isUsageLimitReady = () => Boolean(readStoreConfig()) || !isLimitRequired();

function createLimit(redis: Redis, name: string, requests: number, window: typeof VISITOR_WINDOW | typeof SITE_WINDOW) {
  return new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(requests, window),
    prefix: `thinkix:agent:${name}`,
    ephemeralCache: blockedUntil,
    // The library lets requests through when its own timeout passes. The store's signal fails them instead.
    timeout: 0,
  });
}

function identifyVisitor(request: Request) {
  // Vercel overwrites this header, so a client cannot choose its own address.
  const address = request.headers.get('x-forwarded-for') ?? 'unknown';
  return createHash('sha256').update(address).digest('hex');
}

const refuseUntil = (reset: number, error: string) =>
  refuse(429, error, { 'Retry-After': String(Math.max(1, Math.ceil((reset - Date.now()) / 1000))) });

export async function refuseOverLimit(request: Request): Promise<Response | undefined> {
  const store = readStoreConfig();
  if (!store) {
    return isLimitRequired() ? refuse(503, 'The assistant is not set up on this site yet.') : undefined;
  }

  try {
    const redis = new Redis({ ...store, retry: { retries: 2 }, signal: () => AbortSignal.timeout(STORE_TIMEOUT_MS) });

    const visitor = await createLimit(redis, 'visitor', VISITOR_REQUESTS, VISITOR_WINDOW).limit(identifyVisitor(request));
    if (!visitor.success) {
      return refuseUntil(visitor.reset, 'You are going too fast. Wait up to 10 minutes, then try again.');
    }

    const site = await createLimit(redis, 'site', SITE_REQUESTS, SITE_WINDOW).limit('all');
    if (!site.success) {
      return refuseUntil(site.reset, 'Today’s limit for everyone is used up. Try again tomorrow.');
    }
  } catch (error) {
    console.error('[agent] usage limit', error);
    return refuse(503, 'The assistant is not available right now. Try again in a minute.');
  }
}
