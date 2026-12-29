import { expect, it, vi } from 'vitest';
import { once } from '@/app/api/once';

it('makes one value, and tries again after a failed first try', () => {
  const create = vi.fn(() => ({}));
  create.mockImplementationOnce(() => {
    throw new Error('not set up yet');
  });
  const connect = once(create);

  expect(connect).toThrow('not set up yet');
  expect(connect()).toBe(connect());
  expect(create).toHaveBeenCalledTimes(2);
});
