import { GET as answerAuth } from '@/app/api/auth/[...all]/route';
import { isSignInReady } from '@/app/api/auth/auth';
import { isMcpReady } from '@/app/api/mcp/is-mcp-ready';

export async function GET(request: Request) {
  if (!isMcpReady()) return new Response(null, { status: 404 });
  if (!isSignInReady()) return new Response('Sign-in is not set up on this server.', { status: 503 });
  return answerAuth(request);
}
