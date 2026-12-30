import { requireMcpAuth } from '@better-auth/mcp';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { readCaller, type Caller } from '../agents/connected-apps';
import { logFailure } from '../agents/refusal';
import { AGENT_SCOPES, readMcpAddress } from '../auth/agent-login';
import { getAuth, isSignInReady } from '../auth/auth';
import { once } from '../once';
import { isMcpOpen } from './is-mcp-open';
import { createServer } from './tools';

const mcpHandler = createMcpHandler(({ authInfo }) => createServer(authInfo!.extra!.caller as Caller));

function withoutLogin(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.delete('authorization');
  return new Request(request.url, { method: request.method, headers });
}

type Guard = (request: Request) => Promise<Response>;

const getGuard = once((): Guard =>
  requireMcpAuth(
    getAuth(),
    async (request, claims) => {
      const caller = await readCaller(claims);
      // The token of a disconnected app works for up to an hour more.
      if (!caller) return getGuard()(withoutLogin(request));
      const scopes = String(claims.scope).split(' ');
      return mcpHandler.fetch(request, { authInfo: { token: '', clientId: caller.client.id, scopes, extra: { caller } } });
    },
    { resource: readMcpAddress(), challengeScopes: AGENT_SCOPES },
  ),
);

async function answer(request: Request): Promise<Response> {
  if (!isMcpOpen()) return new Response(null, { status: 404 });
  if (!isSignInReady()) return new Response('Sign-in is not set up on this server.', { status: 503 });
  try {
    return await getGuard()(request);
  } catch (error) {
    logFailure('mcp', error);
    return new Response(null, { status: 500 });
  }
}

export { answer as DELETE, answer as GET, answer as POST };
