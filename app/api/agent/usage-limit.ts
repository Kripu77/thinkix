import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import { connectRedis, isRedisConfigured, redisPrefix } from '../redis';

// Each browser tool call sends another request: a drawing takes about 2, an edit 3 to 5, and the chat pauses at 20.
const REQUESTS_PER_VISITOR = 60;
// Higher, because an office shares one address. It also holds back someone who keeps clearing cookies.
const REQUESTS_PER_ADDRESS = 180;
const REQUESTS_PER_DAY = 1000;

type LimitWindow = Parameters<typeof Ratelimit.fixedWindow>[1];

// Only remembers who is already over a limit, so a flood does not reach the store. The counts live there.
const blockedUntil = new Map<string, number>();

const isLimitRequired = () => process.env.NODE_ENV === 'production';

export const isUsageLimitReady = () => isRedisConfigured() || !isLimitRequired();

function hashAddress(request: Request) {
  // Vercel overwrites this header, so a client cannot choose its own address.
  const address = request.headers.get('x-forwarded-for') ?? 'unknown';
  return createHash('sha256').update(address).digest('hex');
}

const refuseUntil = (reset: number, error: string) =>
  new Response(error, {
    status: 429,
    headers: { 'Retry-After': String(Math.max(1, Math.ceil((reset - Date.now()) / 1000))) },
  });

export async function refuseOverLimit(request: Request, visitorId: string): Promise<Response | undefined> {
  if (!isRedisConfigured() && !isLimitRequired()) return undefined;

  try {
    const redis = connectRedis();
    if (!redis) return new Response('The assistant is not set up on this site yet.', { status: 503 });

    const count = (kind: string, id: string, requests: number, window: LimitWindow) =>
      new Ratelimit({
        redis,
        limiter: Ratelimit.fixedWindow(requests, window),
        prefix: redisPrefix(`limit:${kind}`),
        ephemeralCache: blockedUntil,
        // The library lets requests through when its own timeout passes. The store's timeout fails them instead.
        timeout: 0,
      }).limit(id);

    // Sent together as one request to the store.
    const personal = await Promise.all([
      count('visitor', visitorId, REQUESTS_PER_VISITOR, '10 m'),
      count('address', hashAddress(request), REQUESTS_PER_ADDRESS, '10 m'),
    ]);
    const refused = personal.find(({ success }) => !success);
    if (refused) return refuseUntil(refused.reset, 'You are going too fast. Wait up to 10 minutes, then try again.');

    // Counted last, so someone who is refused above does not use up everyone's day.
    const day = await count('day', 'all', REQUESTS_PER_DAY, '1 d');
    if (!day.success) return refuseUntil(day.reset, 'Today’s limit for everyone is used up. Try again tomorrow.');
  } catch (error) {
    console.error('[agent] usage limit', error);
    return new Response('The assistant is not available right now. Try again in a minute.', { status: 503 });
  }
}
