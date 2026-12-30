import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import type { AssistantUsage } from '@thinkix/ai';
import { connectRedis, isRedisConfigured, redisPrefix } from '../redis';
import { toUtcDay, type StepRecord } from './models';

const REQUESTS_PER_DAY = 40;
const STEPS_PER_DAY = 200;
const STEPS_PER_VISITOR = 60;
const STEPS_PER_ADDRESS = 180;
const NANO_DOLLARS = 1_000_000_000;
const DAY_SECONDS = 86_400;

type LimitWindow = Parameters<typeof Ratelimit.fixedWindow>[1];

const blockedUntil = new Map<string, number>();

const isLimitRequired = () => process.env.NODE_ENV === 'production';

function readSiteLimit(): number | undefined {
  const dollars = process.env.DAILY_AI_LIMIT_USD?.trim() ?? '';
  return /^\d+(\.\d+)?$/.test(dollars) ? Math.round(Number(dollars) * NANO_DOLLARS) : undefined;
}

export const isUsageLimitReady = () =>
  isRedisConfigured() ? readSiteLimit() !== undefined : !isLimitRequired();

const siteTotalKey = (day: Date) => `${redisPrefix('cost')}:${toUtcDay(day)}`;

export async function addToSiteTotal(records: StepRecord[]): Promise<void> {
  const cost = records.reduce((total, record) => total + record.cost, 0n);
  // A write that is tried again could be counted twice.
  const redis = connectRedis({ retries: 0 });
  if (!redis || cost === 0n) return;
  const key = siteTotalKey(records[0].startedAt);
  try {
    await redis.multi().incrby(key, Number(cost)).expire(key, 2 * DAY_SECONDS).exec();
  } catch (error) {
    console.error('[agent] site total', error);
  }
}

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
    const siteLimit = readSiteLimit();
    if (!redis || siteLimit === undefined) {
      return { refusal: new Response('The assistant is not set up on this site yet.', { status: 503 }) };
    }
    const { requests, daySteps, visitorSteps, addressSteps } = createLimits(redis);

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

      const now = new Date();
      const siteTotal = (await redis.get<number>(siteTotalKey(now))) ?? 0;
      const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      if (siteTotal >= siteLimit) {
        return refuseUntil(midnight, 'Today’s limit for everyone is used up. Try again after midnight UTC.');
      }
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
