import { Ratelimit } from '@upstash/ratelimit';
import type { Person } from './allowance';
import { isSignInReady, readPerson } from './auth/auth';
import { hideValues } from './db/hide-values';
import { connectRedis, redisPrefix } from './redis';
import { Refusal } from './refusal';

export type SignedIn = Exclude<Person, { plan: 'guest' }>;

type LimitWindow = Parameters<typeof Ratelimit.fixedWindow>[1];
type Handle = (person: SignedIn) => Promise<Response>;

function refuseOtherSites({ headers }: Request): void {
  const origin = headers.get('origin');
  if (origin === null) return;
  if (!URL.canParse(origin) || new URL(origin).host !== headers.get('host')) throw new Refusal('other-site');
}

async function readSignedIn(request: Request): Promise<SignedIn> {
  const person = isSignInReady() && (await readPerson(request, ''));
  if (!person || person.plan === 'guest') throw new Refusal('signed-out');
  // Another tab may have signed in as someone else since.
  if (request.headers.get('x-thinkix-account') !== person.userId) throw new Refusal('signed-out');
  return person;
}

export function answerSignedIn(kind: string, amount: number, window: LimitWindow = '1 m') {
  async function checkRate({ userId }: SignedIn): Promise<void> {
    const redis = connectRedis({ retries: 0 });
    if (!redis) return;
    const limiter = Ratelimit.fixedWindow(amount, window);
    try {
      const { success } = await new Ratelimit({ redis, limiter, prefix: redisPrefix(`limit:${kind}`) }).limit(userId);
      if (success) return;
    } catch (error) {
      console.error(`[${kind}] rate limit`, error);
      return;
    }
    throw new Refusal('too-many');
  }

  async function run(request: Request, handle: Handle): Promise<Response> {
    try {
      refuseOtherSites(request);
      const person = await readSignedIn(request);
      await checkRate(person);
      return await handle(person);
    } catch (error) {
      if (error instanceof Refusal) return error.toResponse();
      console.error(`[${kind}]`, hideValues(error));
      return new Response(null, { status: 500 });
    }
  }

  return async (request: Request, handle: Handle): Promise<Response> => {
    const response = await run(request, handle);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };
}
