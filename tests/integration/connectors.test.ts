// @vitest-environment jsdom
import { randomBytes, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '@/app/api/allowance';
import { GET as CALLBACK } from '@/app/api/connectors/callback/route';
import { GET as CLEAN } from '@/app/api/connectors/clean/route';
import { GET as LIST } from '@/app/api/connectors/route';
import { DELETE, GET as READ } from '@/app/api/connectors/[id]/route';
import { POST as CALL } from '@/app/api/connectors/[id]/call/route';
import { POST as LOGIN } from '@/app/api/connectors/[id]/login/route';
import { GET as TOOL } from '@/app/api/connectors/[id]/tools/[tool]/route';
import { disconnectAll } from '@/app/api/connectors/store';
import { user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';
import { connections } from '@/app/api/db/connector-schema';
import definitions from '../connector-tools/github.json';

const { session } = vi.hoisted(() => ({ session: { person: {} as Person } }));
vi.mock('@/app/api/auth/auth', () => ({ isSignInReady: () => true, readPerson: async () => session.person }));

const SITE = 'http://localhost';
const HOST = 'https://github.com/login/oauth';
const DAY_MS = 86_400_000;
const CRON_SECRET = randomUUID();

const answerToken = vi.fn<(grant: string) => Response>();
const endGrant = vi.fn<(key: string) => Response>();
const givenKey = vi.fn<() => string>();

const giveToken = () => {
  const key = randomUUID();
  givenKey.mockReturnValue(key);
  return Response.json({ access_token: key, token_type: 'bearer', expires_in: 28_800, refresh_token: randomUUID(), scope: '' });
};

const COMPLETE = { resultType: 'complete' };
const answerTool = vi.fn<(tool: string, input: object) => object>();

function answerAsToolServer(body: string, headers: Headers): Response {
  expect(headers.get('x-mcp-readonly')).toBe('true');
  if (!body) return new Response(null, { status: 405 });
  const { id, method, params } = JSON.parse(body);
  if (id === undefined) return new Response(null, { status: 202 });
  const reply = (answer: object) => Response.json({ jsonrpc: '2.0', id, ...answer });
  if (method === 'server/discover') {
    return reply({ result: { ...COMPLETE, supportedVersions: ['2026-07-28'], capabilities: { tools: {} } } });
  }
  if (method === 'tools/list') return reply({ result: { ...COMPLETE, tools: definitions } });
  if (method === 'tools/call' && (params.arguments.owner ?? null) !== headers.get('mcp-param-owner')) {
    return reply({ error: { code: -32020, message: 'header mismatch' } });
  }
  if (method === 'tools/call') return reply(answerTool(params.name, params.arguments));
  return reply({ error: { code: -32601, message: 'Unknown method' } });
}

const giveText = (text: string) => ({ result: { ...COMPLETE, content: [{ type: 'text', text }] } });

async function answerAsGitHub(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const { host, pathname } = new URL(String(input));
  const body = String(init.body ?? '');
  if (pathname.startsWith('/.well-known/oauth-protected-resource')) {
    return Response.json({ resource: 'https://api.githubcopilot.com/mcp', authorization_servers: [HOST] });
  }
  if (pathname === '/.well-known/oauth-authorization-server/login/oauth') {
    return Response.json({
      issuer: HOST,
      authorization_endpoint: `${HOST}/authorize`,
      token_endpoint: `${HOST}/access_token`,
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
    });
  }
  if (pathname === '/login/oauth/access_token') return answerToken(new URLSearchParams(body).get('grant_type')!);
  if (host === 'api.github.com' && init.method === 'DELETE') return endGrant(JSON.parse(body).access_token);
  if (new Headers(init.headers).get('authorization') !== `Bearer ${givenKey()}`) return new Response(null, { status: 401 });
  if (pathname === '/mcp/readonly') return answerAsToolServer(body, new Headers(init.headers));
  if (pathname === '/user') return Response.json({ login: 'Kripu77' });
  if (pathname === '/user/installations') return Response.json({ installations: [{ id: 1 }, { id: 2 }] });
  if (pathname.endsWith('/repositories')) return Response.json({ total_count: 3, repositories: [{ name: 'thinkix' }] });
  return new Response(null, { status: 404 });
}

async function join(): Promise<string> {
  const userId = randomUUID();
  await connectDatabase().insert(user).values({ id: userId, name: 'Sam', email: `${userId}@example.com` });
  session.person = { plan: 'free', id: userId, userId, since: new Date() };
  return userId;
}

const readUserId = () => (session.person as { userId: string }).userId;
const github = { params: Promise.resolve({ id: 'github' }) };

const ask = (method = 'GET', body?: object) =>
  new Request(`${SITE}/api/connectors`, {
    method,
    headers: { 'x-thinkix-account': readUserId() },
    body: body && JSON.stringify(body),
  });

const ISSUES = { owner: 'Kripu77', repo: 'thinkix' };

async function use(tool: string, input: object = ISSUES) {
  const response = await CALL(ask('POST', { tool, input }), github);
  return { status: response.status, ...(await response.json()) };
}

async function startLogin(body: object = { access: 'read', path: '/connectors' }) {
  const response = await LOGIN(ask('POST', body), github);
  const [cookie] = (response.headers.get('set-cookie') ?? '').split(';');
  const { url } = await response.json();
  return { cookie, state: new URL(url).searchParams.get('state')! };
}

async function comeBack({ cookie, ...answer }: { cookie: string } & Record<string, string>): Promise<URL> {
  const query = new URLSearchParams({ code: 'good', iss: HOST, ...answer });
  if (answer.iss === '') query.delete('iss');
  const response = await CALLBACK(new NextRequest(`${SITE}/api/connectors/callback?${query}`, { headers: { cookie } }));
  expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  return new URL(response.headers.get('location')!);
}

const connect = async () => comeBack(await startLogin());
const list = async () => (await (await LIST(ask())).json()).connections;
const readRow = async (userId = readUserId()) =>
  (await connectDatabase().select().from(connections).where(eq(connections.userId, userId)))[0];
const change = (values: Partial<typeof connections.$inferInsert>) =>
  connectDatabase().update(connections).set(values).where(eq(connections.userId, readUserId()));
const expire = () => change({ expiresAt: new Date(0) });
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
const clean = (secret = CRON_SECRET) =>
  CLEAN(new Request(SITE, { headers: { authorization: `Bearer ${secret}` } }));

describe.skipIf(!process.env.TEST_DATABASE_URL)('connected apps', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('KV_REST_API_URL', '');
    vi.stubEnv('BETTER_AUTH_URL', SITE);
    vi.stubEnv('CONNECTOR_KEYS', `1:${randomBytes(32).toString('base64')}`);
    vi.stubEnv('CONNECTOR_GITHUB_ID', 'id');
    vi.stubEnv('CONNECTOR_GITHUB_SECRET', 'only-for-tests');
    vi.stubEnv('CONNECTOR_GITHUB_SLUG', 'thinkix');
    vi.stubEnv('CRON_SECRET', CRON_SECRET);
    vi.stubGlobal('fetch', vi.fn(answerAsGitHub));
  });
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    answerToken.mockReset().mockImplementation(giveToken);
    vi.spyOn(console, 'info').mockImplementation(() => {});
    answerTool.mockReset().mockReturnValue(giveText('Issue 84'));
    endGrant.mockReset().mockImplementation(() => new Response(null, { status: 204 }));
    await join();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('connects, says who it is, and never shows or stores the key in the open', async () => {
    const back = await comeBack(await startLogin({ access: 'read', path: '/', room: 'our room' }));
    expect(back.href).toBe(`${SITE}/?room=our+room&connected=github`);

    const answer = await (await LIST(ask())).text();
    expect(JSON.parse(answer).connections).toEqual([
      expect.objectContaining({ connector: 'github', access: 'read', accountName: 'Kripu77', state: 'working' }),
    ]);
    expect(answer).not.toContain(givenKey());
    expect(JSON.stringify(await readRow())).not.toContain(givenKey());
    expect(await (await READ(ask(), github)).json()).toEqual({
      count: 6,
      first: 'thinkix',
      changeUrl: 'https://github.com/apps/thinkix/installations/new',
    });
  });

  it('saves nothing when the way back does not match the login that started', async () => {
    const wrong: [string, () => Promise<{ cookie: string } & Record<string, string>>][] = [
      ['state', async () => ({ ...(await startLogin()), state: 'other' })],
      ['issuer', async () => ({ ...(await startLogin()), iss: 'https://evil.example' })],
      ['no issuer', async () => ({ ...(await startLogin()), iss: '' })],
      ['changed cookie', async () => {
        const { cookie, state } = await startLogin();
        return { cookie: `${cookie.slice(0, -4)}AAAA`, state };
      }],
      ['no cookie', async () => ({ ...(await startLogin()), cookie: '' })],
      ['cancelled', async () => ({ ...(await startLogin()), error: 'access_denied' })],
    ];
    for (const [name, prepare] of wrong) {
      const back = await comeBack(await prepare());
      expect(back.searchParams.has('connected'), name).toBe(false);
      expect(await list(), name).toEqual([]);
    }
  });

  it('refuses a login that began over ten minutes ago or as someone else', async () => {
    const login = await startLogin();
    vi.spyOn(Date, 'now').mockReturnValueOnce(Date.now() + 11 * 60_000);
    expect((await comeBack(login)).searchParams.get('failed')).toBe('login');

    const owner = readUserId();
    const second = await startLogin();
    await join();
    expect((await comeBack(second)).searchParams.get('failed')).toBe('github');
    expect(await list()).toEqual([]);
    expect(await readRow(owner)).toBeUndefined();
  });

  it('starts no login for an unknown app, choice or way back', async () => {
    for (const body of [{}, { access: 'write', path: '/' }, { access: 'read', path: 'https://evil.example' }]) {
      expect((await LOGIN(ask('POST', body), github)).status).toBe(400);
    }
    const other = { params: Promise.resolve({ id: 'other' }) };
    expect((await LOGIN(ask('POST', { access: 'read', path: '/' }), other)).status).toBe(404);
  });

  it('refreshes once for 20 requests that arrive together with an expired key', async () => {
    await connect();
    await expire();
    answerToken.mockClear();
    const answers = await Promise.all(Array.from({ length: 20 }, () => READ(ask(), github)));
    expect(answers.map(({ status }) => status)).toEqual(Array(20).fill(200));
    expect(answerToken).toHaveBeenCalledTimes(1);
  });

  it('keeps the login while the app is down, and ends it when a refresh is refused', async () => {
    await connect();
    await expire();
    await change({ alwaysAllowed: ['issue_write'] });
    answerToken.mockImplementation(() => new Response('unicorn', { status: 503 }));
    expect((await READ(ask(), github)).status).toBe(502);
    expect(await readRow()).toMatchObject({ state: 'working', sealed: expect.any(String) });

    answerToken.mockImplementation(() => Response.json({ error: 'bad_refresh_token' }));
    expect((await READ(ask(), github)).status).toBe(409);
    expect(await readRow()).toMatchObject({ state: 'ended', sealed: null, alwaysAllowed: [], access: 'read' });

    answerToken.mockImplementation(giveToken);
    await connect();
    expect(await list()).toEqual([expect.objectContaining({ state: 'working' })]);
  });

  it('never uses, shows or ends someone else’s connection', async () => {
    const owner = readUserId();
    await connect();
    await join();
    expect(await list()).toEqual([]);
    expect((await READ(ask(), github)).status).toBe(404);
    expect((await DELETE(ask('DELETE'), github)).status).toBe(204);
    expect(await readRow(owner)).toMatchObject({ state: 'working' });
  });

  it('disconnects even when the app does not answer', async () => {
    await connect();
    const key = givenKey();
    endGrant.mockImplementation(() => new Response(null, { status: 500 }));
    expect((await DELETE(ask('DELETE'), github)).status).toBe(204);
    expect(endGrant).toHaveBeenCalledWith(key);
    expect(await readRow()).toBeUndefined();
  });

  it('ends every login before an account is deleted', async () => {
    await connect();
    await disconnectAll(readUserId());
    expect(endGrant).toHaveBeenCalledWith(givenKey());
    expect(await readRow()).toBeUndefined();
  });

  it('refuses the clean-up without its secret', async () => {
    expect((await clean('wrong')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', '');
    expect((await clean('')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', CRON_SECRET);
  });

  it('ends a login after 14 days without use, with a fresh key so the app accepts it', async () => {
    await connect();
    await change({ lastUsedAt: daysAgo(13), expiresAt: new Date(0) });
    await clean();
    expect(await readRow()).toMatchObject({ state: 'working' });

    const expiredKey = givenKey();
    await change({ lastUsedAt: daysAgo(15), alwaysAllowed: ['issue_write'] });
    expect((await READ(ask(), github)).status).toBe(409);
    expect(await list()).toEqual([expect.objectContaining({ state: 'unused' })]);
    expect((await clean()).status).toBe(204);
    expect(givenKey()).not.toBe(expiredKey);
    expect(endGrant).toHaveBeenCalledWith(givenKey());
    expect(await readRow()).toMatchObject({ state: 'unused', sealed: null, alwaysAllowed: [], access: 'read' });
  });

  it('keeps a connection that is used while the clean-up is waiting for it', async () => {
    await connect();
    await change({ lastUsedAt: daysAgo(15) });
    const { id } = await readRow();
    const cleaning = await connectDatabase().transaction(async (transaction) => {
      await transaction.update(connections).set({ lastUsedAt: new Date() }).where(eq(connections.id, id));
      const running = clean();
      await new Promise((resolve) => setTimeout(resolve, 200));
      return { running };
    });
    await cleaning.running;
    expect(await readRow()).toMatchObject({ state: 'working', sealed: expect.any(String) });
  });

  it('uses a tool, and counts only that as use of the login', async () => {
    await connect();
    const before = daysAgo(5);
    await change({ lastUsedAt: before });
    const tool = await TOOL(ask(), { params: Promise.resolve({ id: 'github', tool: 'list_issues' }) });
    expect((await tool.json()).input).toContain('"OPEN"');
    expect((await use('list_issues', { owner: 'Kripu77' })).outcome).toBe('wrong-inputs');
    expect((await readRow()).lastUsedAt).toEqual(before);

    expect(await use('list_issues')).toEqual({ status: 200, outcome: 'worked', text: 'Issue 84' });
    expect(answerTool).toHaveBeenCalledExactlyOnceWith('list_issues', ISSUES);
    expect((await readRow()).lastUsedAt.getTime()).toBeGreaterThan(before.getTime());
  });

  it.each([
    ['a missing input', { owner: 'Kripu77' }, 'repo'],
    ['an unknown input', { ...ISSUES, stat: 'OPEN' }, 'stat'],
    ['a choice that is not there', { ...ISSUES, state: 'open' }, 'OPEN'],
  ])('sends nothing for %s, and gives the full input back', async (_name, input, problem) => {
    await connect();
    const { outcome, text } = await use('list_issues', input);
    expect(outcome).toBe('wrong-inputs');
    expect(text.split('Nothing was sent')[0]).toContain(problem);
    expect(text).toContain('"perPage"');
    expect(answerTool).not.toHaveBeenCalled();
  });

  it('refuses a tool that is not on our list, whatever the app offers', async () => {
    await connect();
    for (const tool of ['issue_write', 'delete_file', 'constructor']) {
      expect(await use(tool), tool).toEqual({ status: 404, reason: 'not-found' });
    }
    expect(answerTool).not.toHaveBeenCalled();
  });

  it('refuses a call without a login, with someone else’s, or with an old one', async () => {
    await connect();
    await change({ lastUsedAt: daysAgo(15) });
    expect(await use('list_issues')).toEqual({ status: 409, reason: 'needs-login' });
    await change({ lastUsedAt: daysAgo(13) });
    await join();
    expect(await use('list_issues')).toEqual({ status: 404, reason: 'not-found' });
    session.person = { plan: 'guest', id: randomUUID(), since: new Date() } as Person;
    expect((await use('list_issues')).status).toBe(401);
    expect(answerTool).not.toHaveBeenCalled();
  });

  it('passes on what the app says went wrong, and cuts a long answer', async () => {
    await connect();
    answerTool.mockReturnValue({ result: { ...COMPLETE, isError: true, content: [{ type: 'text', text: 'No such repository' }] } });
    expect(await use('list_issues')).toMatchObject({ outcome: 'failed', text: 'No such repository' });
    answerTool.mockReturnValue({ error: { code: -32602, message: 'Bad cursor' } });
    expect(await use('list_issues')).toMatchObject({ outcome: 'failed', text: expect.stringContaining('Bad cursor') });

    answerTool.mockReturnValue(giveText('🙂'.repeat(20_000)));
    const { text } = await use('list_issues');
    expect(text.length).toBeLessThanOrEqual(24_000);
    expect(text).toMatch(/Ask for less/);
    expect(text.isWellFormed()).toBe(true);
  });

  it('ends the login when the app refuses a key that looks fresh, but not when the app is down', async () => {
    await connect();
    givenKey.mockReturnValue(randomUUID());
    answerToken.mockImplementation(() => new Response('unicorn', { status: 503 }));
    expect(await use('list_issues')).toEqual({ status: 502, reason: 'app-down' });
    expect(await readRow()).toMatchObject({ state: 'working' });

    answerToken.mockImplementation(() => Response.json({ error: 'bad_refresh_token' }));
    expect(await use('list_issues')).toEqual({ status: 409, reason: 'needs-login' });
    expect(await readRow()).toMatchObject({ state: 'ended', sealed: null });
  });

  it('logs only the app, the tool, how it ended and how long it took', async () => {
    await connect();
    await use('list_issues');
    await use('Kripu77 secret plan');
    const calls = vi.mocked(console.info).mock.calls.filter(([label]) => label === '[connectors] call');
    expect(calls.map(([, line]) => line)).toEqual([
      { app: 'github', tool: 'list_issues', outcome: 'worked', ms: expect.any(Number) },
      { app: 'github', tool: 'not listed', outcome: 'not-found', ms: expect.any(Number) },
    ]);
  });
});
