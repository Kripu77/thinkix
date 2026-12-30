import { Ratelimit } from '@upstash/ratelimit';
import type { SignedIn } from '../allowance';
import { isSignInReady, readPerson } from '../auth/auth';
import { hideValues } from '../db/hide-values';
import { connectRedis, redisPrefix } from '../redis';
import { Refusal } from './refusal';
import type { Pro } from './store';

const REQUESTS_PER_MINUTE = 60;

async function checkRate({ userId }: SignedIn): Promise<void> {
  const redis = connectRedis({ retries: 0 });
  if (!redis) return;
  const limiter = Ratelimit.fixedWindow(REQUESTS_PER_MINUTE, '1 m');
  try {
    const { success } = await new Ratelimit({ redis, limiter, prefix: redisPrefix('limit:sync') }).limit(userId);
    if (success) return;
  } catch (error) {
    console.error('[sync] rate limit', error);
    return;
  }
  throw new Refusal('too-many');
}

async function readSignedIn(request: Request): Promise<SignedIn> {
  const person = isSignInReady() && (await readPerson(request, ''));
  if (!person || person.plan === 'guest') throw new Refusal('signed-out');
  // Another tab may have signed in as someone else since.
  if (request.headers.get('x-thinkix-account') !== person.userId) throw new Refusal('signed-out');
  return person;
}

export function requirePro(person: SignedIn): Pro {
  if (person.plan !== 'pro') throw new Refusal('needs-pro');
  return person;
}

type Handle = (person: SignedIn) => Promise<Response>;

async function handleSignedIn(request: Request, handle: Handle): Promise<Response> {
  try {
    const person = await readSignedIn(request);
    await checkRate(person);
    return await handle(person);
  } catch (error) {
    if (error instanceof Refusal) return error.toResponse();
    console.error('[sync]', hideValues(error));
    return new Response(null, { status: 500 });
  }
}

export async function answer(request: Request, handle: Handle): Promise<Response> {
  const response = await handleSignedIn(request, handle);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
