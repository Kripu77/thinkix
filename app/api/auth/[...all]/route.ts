import { getAuth, isSignInReady } from '../auth';

export async function GET(request: Request) {
  if (!isSignInReady()) return new Response(null, { status: 204 });
  return getAuth().handler(request);
}

export async function POST(request: Request) {
  if (!isSignInReady()) return new Response('Sign-in is not set up on this server.', { status: 503 });
  return getAuth().handler(request);
}
