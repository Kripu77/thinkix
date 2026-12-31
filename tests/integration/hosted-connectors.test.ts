// @vitest-environment jsdom
import { randomBytes, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '@/app/api/allowance';
import { GET as CALLBACK } from '@/app/api/connectors/callback/route';
import { GET as CLIENT } from '@/app/api/connectors/client/route';
import { DELETE, GET as READ, PATCH } from '@/app/api/connectors/[id]/route';
import { POST as CALL } from '@/app/api/connectors/[id]/call/route';
import { POST as LOGIN } from '@/app/api/connectors/[id]/login/route';
import { GET as TOOL } from '@/app/api/connectors/[id]/tools/[tool]/route';
import { listReadyApps } from '@/app/api/connectors/apps';
import { user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';
import { connections } from '@/app/api/db/connector-schema';
import linear from '../connector-tools/linear.json';
import notion from '../connector-tools/notion.json';

const { session } = vi.hoisted(() => ({ session: { person: {} as Person } }));
vi.mock('@/app/api/auth/auth', () => ({ isSignInReady: () => true, readPerson: async () => session.person }));

const SITE = 'http://localhost';
const COMPLETE = { resultType: 'complete' };
const WHO = {
  GetCurrentUser: 'user:\n  id: 1\n  name: Sam\n  timezone: Australia/Sydney',
  'notion-get-self': JSON.stringify({ workspace: { id: '1', name: 'Our notes' }, user: { name: 'Sam' } }),
};

const giveToken = vi.fn<() => Response>();
const endLogin = vi.fn<(body: URLSearchParams) => void>();
const callTool = vi.fn<(url: string, tool: string, input: object) => void>();

function answerAsToolServer(url: string, body: string): Response {
  if (!body) return new Response(null, { status: 405 });
  const { id, method, params } = JSON.parse(body);
  const reply = (result: object) => Response.json({ jsonrpc: '2.0', id, result: { ...COMPLETE, ...result } });
  if (method === 'server/discover') return reply({ supportedVersions: ['2026-07-28'], capabilities: { tools: {} } });
  if (method === 'tools/list') return reply({ tools: url.includes('linear') ? linear : notion });
  const who = WHO[params.name as keyof typeof WHO];
  if (!who) callTool(url, params.name, params.arguments);
  return reply({ content: [{ type: 'text', text: who ?? 'Done' }] });
}

async function answerAsApp(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const { origin, pathname, href } = new URL(String(input));
  if (pathname.startsWith('/.well-known/oauth-protected-resource')) {
    return Response.json({ resource: `${origin}/mcp`, authorization_servers: [origin], scopes_supported: ['read', 'write'] });
  }
  if (pathname === '/.well-known/oauth-authorization-server') {
    return Response.json({
      issuer: origin,
      authorization_endpoint: `${origin}/authorize`,
      token_endpoint: `${origin}/token`,
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
    });
  }
  if (pathname === '/token') {
    const body = new URLSearchParams(String(init.body));
    if (body.has('grant_type')) return giveToken();
    endLogin(body);
    return new Response(null, { status: 200 });
  }
  if (new Headers(init.headers).get('authorization') !== 'Bearer good') return new Response(null, { status: 401 });
  return answerAsToolServer(href, String(init.body ?? ''));
}

const readUserId = () => (session.person as { userId: string }).userId;
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const ask = (method = 'GET', body?: object) =>
  new Request(`${SITE}/api/connectors`, {
    method,
    headers: { 'x-thinkix-account': readUserId() },
    body: body && JSON.stringify(body),
  });

async function startLogin(id: string, access: string) {
  const response = await LOGIN(ask('POST', { access, path: '/connectors' }), context(id));
  const cookie = response.headers.get('set-cookie')!.split(';')[0];
  return { cookie, url: new URL((await response.json()).url) };
}

async function connect(id: string, access = 'read') {
  const { cookie, url } = await startLogin(id, access);
  const query = new URLSearchParams({ code: 'good', iss: url.origin, state: url.searchParams.get('state')! });
  await CALLBACK(new NextRequest(`${SITE}/api/connectors/callback?${query}`, { headers: { cookie } }));
}

const readRow = async () =>
  (await connectDatabase().select().from(connections).where(eq(connections.userId, readUserId())))[0];

async function call(id: string, tool: string, input: object) {
  const answer = await (await CALL(ask('POST', { tool, input, isAgreed: true }), context(id))).json();
  return answer.outcome ?? answer.reason;
}

const ISSUE_ID = randomUUID();

describe.skipIf(!process.env.TEST_DATABASE_URL)('Linear and Notion', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('KV_REST_API_URL', '');
    vi.stubEnv('CONNECTOR_KEYS', `1:${randomBytes(32).toString('base64')}`);
    vi.stubEnv('CONNECTOR_GITHUB_ID', '');
    vi.stubGlobal('fetch', vi.fn(answerAsApp));
  });
  beforeEach(async () => {
    vi.stubEnv('BETTER_AUTH_URL', SITE);
    vi.stubEnv('CONNECTOR_LINEAR_LOCAL_ID', 'local');
    vi.stubEnv('CONNECTOR_NOTION_LOCAL_ID', 'local');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    endLogin.mockReset();
    callTool.mockReset();
    giveToken.mockReset().mockImplementation(() =>
      Response.json({ access_token: 'good', token_type: 'bearer', expires_in: 28_800, refresh_token: 'renew' }),
    );
    const userId = randomUUID();
    await connectDatabase().insert(user).values({ id: userId, name: 'Sam', email: `${userId}@example.com` });
    session.person = { plan: 'free', id: userId, userId, since: new Date() };
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('are hidden on this computer without a local id, and use the hosted one on the live site', async () => {
    vi.stubEnv('CONNECTOR_LINEAR_LOCAL_ID', '');
    vi.stubEnv('CONNECTOR_NOTION_LOCAL_ID', '');
    expect(listReadyApps()).toEqual([]);
    vi.stubEnv('BETTER_AUTH_URL', 'https://www.thinkix.app');
    expect(listReadyApps()).toEqual(['linear', 'notion']);
    const { url } = await startLogin('linear', 'read');
    const hosted = await CLIENT().json();
    expect(url.searchParams.get('client_id')).toBe('https://www.thinkix.app/api/connectors/client');
    expect(hosted).toMatchObject({ client_id: url.searchParams.get('client_id'), token_endpoint_auth_method: 'none' });
    expect(hosted.redirect_uris).toEqual([url.searchParams.get('redirect_uri')]);
  });

  it('asks Linear only for what the person chose', async () => {
    expect((await startLogin('linear', 'read')).url.searchParams.get('scope')).toBe('read');
    expect((await startLogin('linear', 'write')).url.searchParams.get('scope')).toBe('read write');
    await connect('linear');
    expect((await PATCH(ask('PATCH', { access: 'write' }), context('linear'))).status).toBe(400);
  });

  it.each([
    ['linear', 'Sam', 'ListTeams', {}, 'https://mcp.linear.app/mcp/readonly'],
    ['notion', 'Our notes', 'notion-fetch', { id: '1' }, 'https://mcp.notion.com/mcp'],
  ])('connects %s, reads, refuses a write and tells it to end the login', async (id, accountName, tool, input, url) => {
    await connect(id);
    expect(await readRow()).toMatchObject({ connector: id, accountName, access: 'read', state: 'working' });
    expect(await call(id, tool, input)).toBe('worked');
    expect(callTool).toHaveBeenCalledExactlyOnceWith(url, tool, input);
    expect(await call(id, id === 'linear' ? 'CreateIssue' : 'notion-create-pages', {})).toBe('read-only');
    expect((await READ(ask(), context(id))).status).toBe(404);

    await DELETE(ask('DELETE'), context(id));
    expect(Object.fromEntries(endLogin.mock.calls[0][0])).toEqual({ token: 'renew', client_id: 'local' });
    expect(await readRow()).toBeUndefined();
  });

  it.each([
    ['linear', 'PostComment', { body: 'Hi', target: { type: 'Issue', id: ISSUE_ID } }, 'worked'],
    ['linear', 'PostComment', { body: 'Hi', target: { type: 'PullRequest', id: ISSUE_ID } }, 'wrong-inputs'],
    ['linear', 'PostComment', { body: 'Hi', target: { type: 'Issue', id: ISSUE_ID }, addToReview: true }, 'wrong-inputs'],
    ['linear', 'CreateIssue', { title: 'Hi', delegate: { id: ISSUE_ID } }, 'wrong-inputs'],
    ['linear', 'CreateIssue', { title: 'Hi', sharedWith: [{ id: ISSUE_ID }] }, 'wrong-inputs'],
    ['linear', 'CreateIssue', { title: 'Hi', synced: true }, 'wrong-inputs'],
    ['linear', 'UpdateIssue', { issue: { id: ISSUE_ID }, sharedWith: [{ type: 'add', ids: [ISSUE_ID] }] }, 'wrong-inputs'],
    ['linear', 'UpdateIssue', { issue: { id: ISSUE_ID }, delegate: { id: ISSUE_ID } }, 'wrong-inputs'],
    ['linear', 'UpdateIssue', { issue: { id: ISSUE_ID }, shouldSyncSlackThread: true }, 'wrong-inputs'],
    ['notion', 'notion-create-pages', { parent: { page_id: '1' }, pages: [{ properties: { title: 'Hi' } }] }, 'worked'],
    ['notion', 'notion-create-pages', { parent: 'memory', pages: [{ content: 'Hi' }] }, 'wrong-inputs'],
    ['notion', 'notion-create-pages', { pages: [{ content: 'Hi', is_skill: true }] }, 'wrong-inputs'],
    ['notion', 'notion-update-page', { page_id: '1', command: 'replace_content', new_str: 'Hi' }, 'worked'],
    ['notion', 'notion-update-page', { page_id: '1', command: 'update_verification' }, 'wrong-inputs'],
    ['notion', 'notion-update-page', { page_id: '1', command: 'update_properties', is_skill: true }, 'wrong-inputs'],
    [
      'notion',
      'notion-update-page',
      { page_id: '1', command: 'replace_content', new_str: 'Hi', allow_deleting_content: true },
      'wrong-inputs',
    ],
  ])('%s: %s with %o is %s', async (id, tool, input, outcome) => {
    await connect(id, 'write');
    expect(await call(id, tool, input)).toBe(outcome);
    expect(callTool).toHaveBeenCalledTimes(outcome === 'worked' ? 1 : 0);
  });

  it('shows the assistant which inputs are not allowed', async () => {
    await connect('notion', 'write');
    const params = Promise.resolve({ id: 'notion', tool: 'notion-update-page' });
    expect(await (await TOOL(ask(), { params })).text()).toMatch(/allow_deleting_content\\?":false/);
  });

  it('ends a login that was refused and can’t be renewed', async () => {
    giveToken.mockImplementation(() => Response.json({ access_token: 'refused', token_type: 'bearer' }));
    await connect('linear');
    expect(await call('linear', 'ListTeams', {})).toBe('needs-login');
    expect(await readRow()).toMatchObject({ state: 'ended', sealed: null });
  });
});
