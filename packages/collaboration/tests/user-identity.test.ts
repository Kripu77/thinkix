import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOrCreateUser, setStoredUser, validateBoardElements } from '@thinkix/collaboration';

function stubStorage(initial: string | null) {
  let value = initial;
  vi.stubGlobal('localStorage', { getItem: () => value, setItem: (_key: string, next: string) => void (value = next) });
}

describe('getOrCreateUser', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['nothing', null],
    ['corrupt JSON', '{'],
    ['null', 'null'],
    ['a user missing fields', '{"id":"anon_1"}'],
    ['fields of the wrong type', '{"id":1,"name":"a","color":"#fff"}'],
  ])('replaces %s in storage with a new user that then sticks', (_name, stored) => {
    stubStorage(stored);
    const user = getOrCreateUser();
    expect(user).toMatchObject({
      id: expect.stringMatching(/^anon_[\da-f-]{36}$/),
      name: expect.stringMatching(/\S/),
      color: expect.stringMatching(/^#[\dA-F]{6}$/),
    });
    expect(getOrCreateUser()).toEqual(user);
  });

  it('keeps a renamed user', () => {
    stubStorage(null);
    const renamed = { ...getOrCreateUser(), name: 'Kai' };
    setStoredUser(renamed);
    expect(getOrCreateUser()).toEqual(renamed);
  });
});

it('validateBoardElements separates elements that cannot be synced', () => {
  const valid = [{ id: 'a' }, { id: 'b', type: 'geometry' }];
  const invalid = [null, 'x', {}, { id: ' ' }, { id: 1 }, { id: 'c', type: 2 }];
  expect(validateBoardElements([...valid, ...invalid])).toEqual({ valid, invalid });
});
