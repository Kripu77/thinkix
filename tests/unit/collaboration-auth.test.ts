// Happy DOM drops the cookie headers these tests are about.
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/collaboration/auth/route';

const { allow, prepareSession } = vi.hoisted(() => {
  const allow = vi.fn();
  const authorize = async () => ({ status: 200, body: '{"token":"t"}' });
  return { allow, prepareSession: vi.fn(() => ({ allow, FULL_ACCESS: 'full', authorize })) };
});
vi.mock('@liveblocks/node', () => ({
  Liveblocks: class {
    prepareSession = prepareSession;
  },
}));

const room = '6f9619ff-8b86-4d01-b42d-00cf4fc964ff';

const post = (body: unknown, cookie?: string) =>
  POST(new NextRequest('http://localhost/api/collaboration/auth', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: cookie ? { cookie } : {},
  }));

async function enter(cookie?: string, body: object = {}) {
  const response = await post({ ...body, room }, cookie);
  const [id] = prepareSession.mock.lastCall as unknown as [string];
  return { id, cookie: response.headers.get('set-cookie')!.split(';')[0] };
}

describe('POST /api/collaboration/auth', () => {
  beforeEach(() => vi.stubEnv('LIVEBLOCKS_SECRET_KEY', 'sk_test'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('grants access to the requested room only', async () => {
    const response = await post({ room });
    expect(response.status).toBe(200);
    expect(allow.mock.calls).toEqual([[room, 'full']]);
  });

  it('knows a returning visitor by the cookie, whatever id the body names', async () => {
    const first = await enter();
    const other = await enter();
    expect(other.id).not.toBe(first.id);
    expect(await enter(first.cookie, { userId: other.id })).toEqual(first);
  });

  it.each([
    ['names someone else’s id', (mine: string, theirs: string) => mine.replace(/anon_[^.]+/, theirs)],
    ['carries no signature', (_mine: string, theirs: string) => `thinkix_visitor=v1.${theirs}`],
    ['has another version', (_mine: string, _theirs: string, victim: string) => victim.replace('v1', 'v2')],
    ['is not a visitor at all', () => 'thinkix_visitor=.'],
  ])('gives a new identity when the cookie %s', async (_name, forge) => {
    const victim = await enter();
    const attacker = await enter();
    const { id } = await enter(forge(attacker.cookie, victim.id, victim.cookie));
    expect(id).toMatch(/^anon_[\da-f-]{36}$/);
    expect([victim.id, attacker.id]).not.toContain(id);
  });

  it('refuses in production until a long enough secret is set, and then locks the cookie down', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const secret of ['', 'short']) {
      vi.stubEnv('VISITOR_SECRET', secret);
      expect((await post({ room })).status).toBe(501);
    }
    expect(prepareSession).not.toHaveBeenCalled();

    vi.stubEnv('VISITOR_SECRET', 's'.repeat(32));
    const cookie = (await post({ room })).headers.get('set-cookie');
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax']) expect(cookie).toContain(attribute);
  });

  it.each([
    ['a wildcard room', { room: '*' }],
    ['a wildcard prefix', { room: 'team-*' }],
    ['no room', {}],
    ['an oversized room', { room: 'a'.repeat(129) }],
    ['a room that is not text', { room: { toString: 'x' } }],
    ['null', 'null'],
    ['malformed JSON', '{'],
  ])('rejects %s', async (_name, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(prepareSession).not.toHaveBeenCalled();
  });

  it('reports 501 when no secret key is configured', async () => {
    vi.stubEnv('LIVEBLOCKS_SECRET_KEY', '');
    expect((await post({ room })).status).toBe(501);
  });
});
