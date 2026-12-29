import { expect, it } from 'vitest';
import { findFreeName } from '@thinkix/shared';

it.each([
  ['Trip', ['Plan'], 'Trip'],
  ['Trip', ['Trip'], 'Trip 2'],
  ['Trip', ['Trip', 'Trip 2', 'Trip 3'], 'Trip 4'],
  ['Trip', ['Trip', 'Trip 3'], 'Trip 2'],
  ['TRIP', ['trip', 'trip 2'], 'TRIP'],
])('names %s beside %j as %s', (base, taken, name) => {
  expect(findFreeName(base, new Set(taken))).toBe(name);
});

it('can treat capital letters as the same name', () => {
  expect(findFreeName('TRIP', new Set(['trip', 'trip 2']), (name) => name.toLowerCase())).toBe('TRIP 3');
});
