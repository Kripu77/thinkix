import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import { GUEST_ADDRESS_DAILY_LIMIT } from '../allowance/limits';
import { isDatabaseConfigured } from '../db/client';
import { connectRedis, isRedisConfigured, redisPrefix } from '../redis';
import { toUtcDay, type StepRecord } from './models';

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

export function isUsageLimitReady(): boolean {
  if (isLimitRequired() && !isDatabaseConfigured()) return false;
  return isRedisConfigured() ? readSiteLimit() !== undefined : !isLimitRequired();
}

const costKey = (day: Date, address?: string) =>
  [redisPrefix('cost'), toUtcDay(day), ...(address ? [address] : [])].join(':');

export async function addToDailyTotals(records: StepRecord[], guestAddress?: string): Promise<void> {
  const cost = records.reduce((total, record) => total + record.cost, 0n);
  // A write that is tried again could be counted twice.
  const redis = connectRedis({ retries: 0 });
  if (!redis || cost === 0n) return;
  const day = records[0].startedAt;
  const keys = [costKey(day), ...(guestAddress ? [costKey(day, guestAddress)] : [])];
  const totals = redis.multi();
  for (const key of keys) totals.incrby(key, Number(cost)).expire(key, 2 * DAY_SECONDS);
  try {
    await totals.exec();
  } catch (error) {
    console.error('[agent] daily totals', error);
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
    visitorSteps: create('visitor-steps', STEPS_PER_VISITOR, '10 m'),
    addressSteps: create('address-steps', STEPS_PER_ADDRESS, '10 m'),
  };
}

export function hashAddress(request: Request) {
  const address = request.headers.get('x-forwarded-for') ?? 'unknown';
  return createHash('sha256').update(address).digest('hex');
}

export const refuseUntil = (reset: number | Date, error: string) =>
  new Response(error, {
    status: 429,
    headers: { 'Retry-After': String(Math.max(1, Math.ceil((Number(reset) - Date.now()) / 1000))) },
  });

export async function refuseTooMany(address: string, visitorId: string, isGuest: boolean): Promise<Response | undefined> {
  const redis = connectRedis();
  if (!redis) return undefined;

  try {
    const now = new Date();
    const { visitorSteps, addressSteps } = createLimits(redis);
    const [ownSteps, sharedSteps, [siteTotal, addressTotal]] = await Promise.all([
      visitorSteps.limit(visitorId),
      addressSteps.limit(address),
      redis.mget<(number | null)[]>(costKey(now), costKey(now, address)),
    ]);

    const tooFast = [ownSteps, sharedSteps].find(({ success }) => !success);
    if (tooFast) return refuseUntil(tooFast.reset, 'You are going too fast. Wait up to 10 minutes, then try again.');

    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    if ((siteTotal ?? 0) >= (readSiteLimit() ?? 0)) {
      return refuseUntil(midnight, 'Today’s limit for everyone is used up. Try again after midnight UTC.');
    }
    if (isGuest && (addressTotal ?? 0) >= GUEST_ADDRESS_DAILY_LIMIT) {
      return refuseUntil(midnight, 'Guests on your network have used today’s AI. Sign in, or try again after midnight UTC.');
    }
  } catch (error) {
    console.error('[agent] usage limit', error);
    return new Response('The assistant is not available right now. Try again in a minute.', { status: 503 });
  }
}
