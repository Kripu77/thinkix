import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Avatar, validateBoardElements } from '@thinkix/collaboration';
import { getOrCreateName } from '../src/user-identity';

const stored = new Map<string, string>();

describe('getOrCreateName', () => {
  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['nothing', null],
    ['corrupt JSON', '{'],
    ['a name that is not text', '{"id":"anon_1","name":1}'],
  ])('makes a name that sticks from %s', (_name, oldUser) => {
    if (oldUser) stored.set('thinkix:collaboration:user', oldUser);
    const name = getOrCreateName();
    expect(name).toMatch(/\S/);
    expect(getOrCreateName()).toBe(name);
  });

  it('keeps only the nickname from earlier versions', () => {
    stored.set('thinkix:collaboration:user', '{"id":"anon_1","name":"Kai","color":"#C2410C"}');
    stored.set('thinkix:collaboration:secret', 'old');
    expect(getOrCreateName()).toBe('Kai');
    expect([...stored.values()]).toEqual(['Kai']);
  });

  it('uses the account name over a guest’s, and never keeps it for guests', () => {
    stored.set('thinkix:collaboration:name', 'Faithful Cockroach');
    expect(getOrCreateName('Ada')).toBe('Ada');
    expect(getOrCreateName()).toBe('Faithful Cockroach');
  });

  it('still gives a name when the browser refuses storage', () => {
    const refuse = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(getOrCreateName()).toMatch(/\S/);
    expect(getOrCreateName('Ada')).toBe('Ada');
  });
});

it.each([
  ['no id', {}],
  ['an id from before they were hashed', { userId: 'anon_6f9619ff-8b86-4d01-b42d-00cf4fc964ff' }],
])('still draws an author with %s', (_name, author) => {
  render(createElement(Avatar, { name: 'Kai', ...author }));
  expect(screen.getByText('K')).toBeDefined();
});

it('validateBoardElements separates elements that cannot be synced', () => {
  const valid = [{ id: 'a' }, { id: 'b', type: 'geometry' }];
  const invalid = [null, 'x', {}, { id: ' ' }, { id: 1 }, { id: 'c', type: 2 }];
  expect(validateBoardElements([...valid, ...invalid])).toEqual({ valid, invalid });
});
