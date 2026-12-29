import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getOrCreateIdentity } from '@thinkix/collaboration';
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

const valid = {
  room: '6f9619ff-8b86-4d01-b42d-00cf4fc964ff',
  userSecret: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  userName: '用户 "x"',
  userColor: '#E57373',
};

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/collaboration/auth', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));

describe('POST /api/collaboration/auth', () => {
  beforeEach(() => vi.stubEnv('LIVEBLOCKS_SECRET_KEY', 'sk_test'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('grants access to the requested room only, under the id the browser shows', async () => {
    const { secret, user } = await getOrCreateIdentity();
    const response = await post({ ...valid, userSecret: secret });
    expect(response.status).toBe(200);
    expect(allow.mock.calls).toEqual([[valid.room, 'full']]);
    expect(prepareSession).toHaveBeenCalledExactlyOnceWith(user.id, expect.anything());
  });

  it('does not let someone who saw a public id become that person', async () => {
    await post(valid);
    const [[victimId]] = prepareSession.mock.calls as unknown as [[string]];
    prepareSession.mockClear();

    await post({ ...valid, userId: victimId, userSecret: victimId });
    await post({ ...valid, userId: victimId, userSecret: crypto.randomUUID() });
    expect(prepareSession).not.toHaveBeenCalledWith(victimId, expect.anything());
  });

  it.each([
    ['a wildcard room', { ...valid, room: '*' }],
    ['a wildcard prefix', { ...valid, room: 'team-*' }],
    ['no room', { ...valid, room: undefined }],
    ['an oversized room', { ...valid, room: 'a'.repeat(129) }],
    ['a secret that is not a UUID', { ...valid, userSecret: 'admin' }],
    ['a blank name', { ...valid, userName: '  ' }],
    ['a non-string name', { ...valid, userName: { toString: 'x' } }],
    ['a colour that is not hex', { ...valid, userColor: 'url(https://evil.test)' }],
    ['null', 'null'],
    ['malformed JSON', '{'],
  ])('rejects %s', async (_name, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(prepareSession).not.toHaveBeenCalled();
  });

  it('truncates an oversized name', async () => {
    await post({ ...valid, userName: 'n'.repeat(10_000) });
    expect(prepareSession).toHaveBeenCalledWith(expect.any(String), {
      userInfo: { name: 'n'.repeat(50), color: valid.userColor },
    });
  });

  it('reports 501 when no secret key is configured', async () => {
    vi.stubEnv('LIVEBLOCKS_SECRET_KEY', '');
    expect((await post(valid)).status).toBe(501);
  });
});
