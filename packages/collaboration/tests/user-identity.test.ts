import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Avatar, getOrCreateIdentity, setStoredUser, validateBoardElements } from '@thinkix/collaboration';

const USER_KEY = 'thinkix:collaboration:user';
const SECRET_KEY = 'thinkix:collaboration:secret';

describe('getOrCreateIdentity', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['nothing', null, null],
    ['corrupt values', '{', 'not a secret'],
    ['a user missing fields', '{"id":"anon_1"}', null],
    ['fields of the wrong type', '{"id":1,"name":"a","color":"#fff"}', null],
  ])('replaces %s in storage with a new user that then sticks', async (_name, user, secret) => {
    if (user) localStorage.setItem(USER_KEY, user);
    if (secret) localStorage.setItem(SECRET_KEY, secret);
    const identity = await getOrCreateIdentity();
    expect(identity).toEqual({
      secret: expect.stringMatching(/^[\da-f-]{36}$/),
      user: {
        id: expect.stringMatching(/^anon_[\da-f]{64}$/),
        name: expect.stringMatching(/\S/),
        color: expect.stringMatching(/^#[\dA-F]{6}$/),
      },
    });
    expect(await getOrCreateIdentity()).toEqual(identity);
  });

  it('keeps the nickname from before ids were private, but not the id everyone saw', async () => {
    const seen = { id: 'anon_6f9619ff-8b86-4d01-b42d-00cf4fc964ff', name: 'Kai', color: '#C2410C' };
    setStoredUser(seen);
    const { secret, user } = await getOrCreateIdentity();
    expect(user.name).toBe('Kai');
    expect(user.id).not.toBe(seen.id);
    expect(seen.id).not.toContain(secret);
  });

  it('still gives a user when the browser refuses storage', async () => {
    const refuse = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    expect((await getOrCreateIdentity()).user.id).toMatch(/^anon_/);
  });
});

it.each([
  ['no id', {}],
  ['an id from before they were hashed', { userId: 'anon_6f9619ff-8b86-4d01-b42d-00cf4fc964ff' }],
])('still draws an author with %s', (_name, author) => {
  render(createElement(Avatar, { name: 'Kai', ...author }));
  expect(screen.getByText('K')).toBeInTheDocument();
});

it('validateBoardElements separates elements that cannot be synced', () => {
  const valid = [{ id: 'a' }, { id: 'b', type: 'geometry' }];
  const invalid = [null, 'x', {}, { id: ' ' }, { id: 1 }, { id: 'c', type: 2 }];
  expect(validateBoardElements([...valid, ...invalid])).toEqual({ valid, invalid });
});
