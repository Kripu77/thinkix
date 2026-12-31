// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/auth/[...all]/route';
import { isSignInReady, readPerson } from '@/app/api/auth/auth';
import { clearPerson } from '@/app/api/allowance';
import { disconnectAll } from '@/app/api/connectors/store';
import { account, session, user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';

vi.mock('@/app/api/allowance', () => ({ clearPerson: vi.fn() }));
vi.mock('@/app/api/connectors/store', () => ({ disconnectAll: vi.fn() }));

const ORIGIN = 'http://localhost:3000';
const SETTINGS = {
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
  BETTER_AUTH_URL: ORIGIN,
  GITHUB_CLIENT_ID: 'github',
  GITHUB_CLIENT_SECRET: 'github-secret',
  GOOGLE_CLIENT_ID: 'google',
  GOOGLE_CLIENT_SECRET: 'google-secret',
};

interface Profile {
  id: string;
  email: string;
  isVerified: boolean;
}

const createProfile = (changes: Partial<Profile> = {}): Profile => ({
  id: String(Math.floor(Math.random() * 1e12)),
  email: `${randomUUID()}@example.com`,
  isVerified: true,
  ...changes,
});

function answerAsProvider({ id, email, isVerified }: Profile) {
  const claims = { sub: id, name: 'Sam', email, email_verified: isVerified };
  const idToken = `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sign`;
  const answers: Record<string, unknown> = {
    'https://github.com/login/oauth/access_token': { access_token: 'token', token_type: 'bearer' },
    'https://api.github.com/user': { id, login: 'sam', email },
    'https://api.github.com/user/emails': [{ email, verified: isVerified, primary: true }],
    'https://oauth2.googleapis.com/token': { access_token: 'token', id_token: idToken },
  };
  vi.stubGlobal('fetch', async (input: string | URL | Request) =>
    Response.json(answers[input instanceof Request ? input.url : String(input)]),
  );
}

const readCookies = (response: Response) =>
  response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');

const post = (path: string, body: object, cookie = '') =>
  POST(
    new Request(`${ORIGIN}/api/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: ORIGIN, cookie },
      body: JSON.stringify(body),
    }),
  );

async function signIn(provider: 'github' | 'google', profile: Profile, { path = 'sign-in/social', cookie = '' } = {}) {
  answerAsProvider(profile);
  const started = await post(path, { provider, callbackURL: '/?room=r', errorCallbackURL: '/?room=r' }, cookie);
  const state = new URL((await started.json()).url).searchParams.get('state');
  const back = await GET(
    new Request(`${ORIGIN}/api/auth/callback/${provider}?code=code&state=${state}`, {
      headers: { cookie: [readCookies(started), cookie].filter(Boolean).join('; ') },
    }),
  );
  return { cookie: readCookies(back), landedOn: back.headers.get('location') };
}

const read = (cookie: string) => readPerson(new Request(ORIGIN, { headers: { cookie } }), 'visitor');
const findUsers = (email: string) => connectDatabase().select().from(user).where(eq(user.email, email));

describe('sign-in without its settings', () => {
  it('is off and leaves everyone a guest', async () => {
    expect(isSignInReady()).toBe(false);
    expect(await read('better-auth.session_token=anything')).toEqual({ plan: 'guest', id: 'visitor' });
    expect((await GET(new Request(`${ORIGIN}/api/auth/get-session`))).status).toBe(204);
  });
});

describe.skipIf(!SETTINGS.DATABASE_URL)('sign-in', () => {
  beforeAll(() => {
    for (const [name, value] of Object.entries(SETTINGS)) vi.stubEnv(name, value);
  });

  beforeEach(() => {
    vi.mocked(clearPerson).mockReset();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('reads the free person from a valid session, and the guest from none, an expired or a deleted one', async () => {
    const profile = createProfile();
    const { cookie, landedOn } = await signIn('github', profile);
    const [{ id, createdAt }] = await findUsers(profile.email);

    expect(landedOn).toBe('/?room=r');
    expect(await read(cookie)).toEqual({ plan: 'free', id, userId: id, since: createdAt });
    expect(await read('')).toEqual({ plan: 'guest', id: 'visitor' });

    await connectDatabase().update(session).set({ expiresAt: new Date(0) }).where(eq(session.userId, id));
    expect(await read(cookie)).toEqual({ plan: 'guest', id: 'visitor' });

    const again = await signIn('github', profile);
    await connectDatabase().delete(session).where(eq(session.userId, id));
    expect(await read(again.cookie)).toEqual({ plan: 'guest', id: 'visitor' });
  });

  it('never extends a session where its cookie cannot follow', async () => {
    const profile = createProfile();
    const { cookie } = await signIn('github', profile);
    const [{ id }] = await findUsers(profile.email);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await connectDatabase().update(session).set({ expiresAt }).where(eq(session.userId, id));

    expect(await read(cookie)).toMatchObject({ plan: 'free' });
    const [stored] = await connectDatabase().select().from(session).where(eq(session.userId, id));
    expect(stored.expiresAt).toEqual(expiresAt);
  });

  it('keeps no provider token, even after a second sign-in', async () => {
    const profile = createProfile();
    await signIn('google', profile);
    await signIn('google', profile);
    const [{ id }] = await findUsers(profile.email);
    const [stored] = await connectDatabase().select().from(account).where(eq(account.userId, id));
    expect(stored).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  });

  it.each([
    ['session', 'GET', 'get-session'],
    ['account', 'POST', 'delete-user'],
  ])('keeps people out of the logs when the %s table fails', async (table, method, path) => {
    const { cookie } = await signIn('google', createProfile());
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const [name, away] = [sql.identifier(table), sql.identifier(`${table}_away`)];
    await connectDatabase().execute(sql`ALTER TABLE ${name} RENAME TO ${away}`);
    try {
      const headers = { cookie, origin: ORIGIN, 'content-type': 'application/json' };
      const request = new Request(`${ORIGIN}/api/auth/${path}`, { method, headers, body: method === 'POST' ? '{}' : null });
      expect((await (method === 'POST' ? POST : GET)(request)).status).toBe(500);
    } finally {
      await connectDatabase().execute(sql`ALTER TABLE ${away} RENAME TO ${name}`);
    }
    const logged = log.mock.calls.flat().map((detail) => inspect(detail)).join();
    expect(logged).toContain('does not exist');
    expect(logged).not.toContain('params');
  });

  it('gives one person with a verified email one account across GitHub and Google', async () => {
    const profile = createProfile();
    const first = await signIn('github', profile);
    const second = await signIn('google', { ...profile, id: '7' + profile.id });

    expect(await read(second.cookie)).toEqual(await read(first.cookie));
    expect(await findUsers(profile.email)).toHaveLength(1);
  });

  it.each(['github', 'google'] as const)('lets an unverified %s email neither link nor take the address', async (provider) => {
    const owner = createProfile();
    await signIn(provider === 'github' ? 'google' : 'github', owner);
    const stranger = await signIn(provider, createProfile({ email: owner.email, isVerified: false }));
    const newcomer = createProfile({ isVerified: false });
    const early = await signIn(provider, newcomer);

    expect(stranger.landedOn).toMatch(/^\/\?room=r&error=account_not_linked/);
    expect(early.landedOn).toMatch(/^\/\?room=r&error=email_not_verified/);
    for (const { cookie } of [stranger, early]) expect(await read(cookie)).toMatchObject({ plan: 'guest' });
    expect(await findUsers(newcomer.email)).toEqual([]);
  });

  it('connects a GitHub account with another email, but never one that belongs to someone else', async () => {
    const [mine, theirs] = [createProfile(), createProfile()];
    const google = await signIn('google', createProfile());
    const { cookie: other } = await signIn('github', theirs);
    const connect = (profile: Profile) => signIn('github', profile, { path: 'link-social', cookie: google.cookie });

    expect((await connect(createProfile({ isVerified: false }))).landedOn).toMatch(/error=email_not_verified/);
    expect((await connect(theirs)).landedOn).toMatch(/error=account_already_linked_to_different_user/);
    expect((await connect(mine)).landedOn).toBe('/?room=r');
    const again = await signIn('github', mine);
    expect(await read(again.cookie)).toEqual(await read(google.cookie));
    expect(await read(other)).not.toEqual(await read(google.cookie));
  });

  it('deletes the user, sessions and accounts together, or nothing when the allowance cannot be cleared', async () => {
    const profile = createProfile();
    const { cookie } = await signIn('github', profile);
    const [{ id }] = await findUsers(profile.email);

    vi.mocked(clearPerson).mockRejectedValueOnce(new Error('database is down'));
    expect((await post('delete-user', {}, cookie)).ok).toBe(false);
    expect(await read(cookie)).toMatchObject({ plan: 'free', id });

    expect((await post('delete-user', {}, cookie)).ok).toBe(true);
    expect(clearPerson).toHaveBeenLastCalledWith(id);
    expect(disconnectAll).toHaveBeenLastCalledWith(id);
    expect(await read(cookie)).toEqual({ plan: 'guest', id: 'visitor' });
    expect(await findUsers(profile.email)).toEqual([]);
    expect(await connectDatabase().select().from(account).where(eq(account.userId, id))).toEqual([]);
  });

  it('signs in and out from the address without www, past a cookie from before', async () => {
    const [www, bare] = ['https://www.thinkix.test', 'https://thinkix.test'];
    vi.stubEnv('BETTER_AUTH_URL', www);
    vi.resetModules();
    const auth = await import('@/app/api/auth/[...all]/route');
    const { getAuth, readPerson: read } = await import('@/app/api/auth/auth');
    const old = '__Secure-better-auth.session_token=old; __Secure-better-auth.state=old';
    const send = (path: string, body: object, cookie = old) =>
      auth.POST(
        new Request(`${bare}/api/auth/${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', origin: bare, cookie },
          body: JSON.stringify(body),
        }),
      );

    answerAsProvider(createProfile());
    const started = await send('sign-in/social', { provider: 'github', callbackURL: `${bare}/?room=r` });
    const page = new URL((await started.json()).url);
    expect(page.searchParams.get('redirect_uri')).toBe(`${www}/api/auth/callback/github`);
    const back = await auth.GET(
      new Request(`${www}/api/auth/callback/github?code=code&state=${page.searchParams.get('state')}`, {
        headers: { cookie: `${old}; ${readCookies(started)}` },
      }),
    );
    expect(back.headers.get('location')).toBe(`${bare}/?room=r`);
    for (const line of back.headers.getSetCookie()) expect(line).toContain('Domain=thinkix.test;');

    const cookie = `${old}; ${readCookies(back)}`;
    expect(await read(new Request(bare, { headers: { cookie } }), 'visitor')).toMatchObject({ plan: 'free' });
    expect((await send('sign-out', {}, cookie)).status).toBe(200);
    expect(await read(new Request(www, { headers: { cookie } }), 'visitor')).toMatchObject({ plan: 'guest' });

    // Better Auth refuses no address in a test, so this asks its check directly.
    const context = await getAuth().$context;
    const elsewhere = ['https://thinkix.test.evil.example', 'https://thinkix.test@evil.example', 'https://other.thinkix.test', 'http://thinkix.test', '//evil.example'];
    expect(context.isTrustedOrigin(bare)).toBe(true);
    expect(elsewhere.filter((address) => context.isTrustedOrigin(address, { allowRelativePaths: true }))).toEqual([]);
  });
});
