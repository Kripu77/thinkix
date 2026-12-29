import { hideValues } from '../../db/hide-values';
import { getAuth, isSignInReady } from '../auth';

async function answer(request: Request): Promise<Response> {
  try {
    return await getAuth().handler(request);
  } catch (error) {
    console.error('[auth]', hideValues(error));
    return new Response(null, { status: 500 });
  }
}

export async function GET(request: Request) {
  if (!isSignInReady()) return new Response(null, { status: 204 });
  return answer(request);
}

export async function POST(request: Request) {
  if (!isSignInReady()) return new Response('Sign-in is not set up on this server.', { status: 503 });
  return answer(request);
}
