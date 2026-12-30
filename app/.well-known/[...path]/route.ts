import { GET as answerAuth } from '@/app/api/auth/[...all]/route';
import { isSignInReady } from '@/app/api/auth/auth';
import { isMcpOpen } from '@/app/api/mcp/is-mcp-open';

export async function GET(request: Request) {
  if (!isMcpOpen()) return new Response(null, { status: 404 });
  if (!isSignInReady()) return new Response('Sign-in is not set up on this server.', { status: 503 });
  return answerAuth(request);
}
