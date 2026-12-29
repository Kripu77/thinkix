import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import type { AssistantUsage } from '@thinkix/ai';
import { connectRedis, isRedisConfigured, redisPrefix } from '../redis';

const REQUESTS_PER_DAY = 40;
const STEPS_PER_DAY = 200;
const STEPS_PER_VISITOR = 60;
const STEPS_PER_ADDRESS = 180;
const SITE_STEPS_PER_DAY = 1000;

type LimitWindow = Parameters<typeof Ratelimit.fixedWindow>[1];

const blockedUntil = new Map<string, number>();

const isLimitRequired = () => process.env.NODE_ENV === 'production';

export const isUsageLimitReady = () => isRedisConfigured() || !isLimitRequired();

function createLimits(redis: Redis) {
  const create = (kind: string, amount: number, window: LimitWindow) =>
    new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(amount, window),
      prefix: redisPrefix(`limit:${kind}`),
      ephemeralCache: blockedUntil,
      // The library lets requests through on its own timeout.
      timeout: 0,
    });
  return {
    requests: create('requests', REQUESTS_PER_DAY, '1 d'),
    daySteps: create('day-steps', STEPS_PER_DAY, '1 d'),
    visitorSteps: create('visitor-steps', STEPS_PER_VISITOR, '10 m'),
    addressSteps: create('address-steps', STEPS_PER_ADDRESS, '10 m'),
    siteSteps: create('site-steps', SITE_STEPS_PER_DAY, '1 d'),
  };
}

interface Count {
  remaining: number;
  limit: number;
  reset: number;
}

const toUsage = (requests: Count, daySteps: Pick<Count, 'remaining'>): AssistantUsage => ({
  remaining: daySteps.remaining > 0 ? requests.remaining : 0,
  limit: requests.limit,
  resetsAt: requests.reset,
});

function hashAddress(request: Request) {
  // Vercel overwrites this header, so a client cannot fake its address.
  const address = request.headers.get('x-forwarded-for') ?? 'unknown';
  return createHash('sha256').update(address).digest('hex');
}

const refuseUntil = (reset: number, error: string) =>
  new Response(error, {
    status: 429,
    headers: { 'Retry-After': String(Math.max(1, Math.ceil((reset - Date.now()) / 1000))) },
  });

export async function readUsage(visitorId: string): Promise<AssistantUsage | undefined> {
  const redis = connectRedis();
  if (!redis) return undefined;
  const { requests, daySteps } = createLimits(redis);
  try {
    return toUsage(...(await Promise.all([requests.getRemaining(visitorId), daySteps.getRemaining(visitorId)])));
  } catch (error) {
    console.error('[agent] usage', error);
    return undefined;
  }
}

interface LimitResult {
  refusal?: Response;
  usage?: AssistantUsage;
}

export async function countStep(request: Request, visitorId: string, isNewRequest: boolean): Promise<LimitResult> {
  if (!isRedisConfigured() && !isLimitRequired()) return {};

  try {
    const redis = connectRedis();
    if (!redis) return { refusal: new Response('The assistant is not set up on this site yet.', { status: 503 }) };
    const { requests, daySteps, visitorSteps, addressSteps, siteSteps } = createLimits(redis);

    const [ownRequests, ownDay, ...recent] = await Promise.all([
      isNewRequest
        ? requests.limit(visitorId)
        : requests.getRemaining(visitorId).then((count) => ({ ...count, success: true })),
      daySteps.limit(visitorId),
      visitorSteps.limit(visitorId),
      addressSteps.limit(hashAddress(request)),
    ]);

    const findRefusal = async () => {
      if (!ownRequests.success || !ownDay.success) {
        return refuseUntil(ownDay.reset, 'That was not sent, because today’s requests are used up.');
      }
      const tooFast = recent.find(({ success }) => !success);
      if (tooFast) return refuseUntil(tooFast.reset, 'You are going too fast. Wait up to 10 minutes, then try again.');

      // Last, so a refused request does not use up everyone's day.
      const site = await siteSteps.limit('all');
      if (!site.success) return refuseUntil(site.reset, 'Today’s limit for everyone is used up. Try again tomorrow.');
    };

    const refusal = await findRefusal();
    const isWasted = refusal && isNewRequest && ownRequests.success;
    const left = isWasted ? await requests.limit(visitorId, { rate: -1 }) : ownRequests;
    return { refusal, usage: toUsage(left, ownDay) };
  } catch (error) {
    console.error('[agent] usage limit', error);
    return { refusal: new Response('The assistant is not available right now. Try again in a minute.', { status: 503 }) };
  }
}
