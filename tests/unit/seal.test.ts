import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { open, seal } from '@/app/api/connectors/seal';

const OLD = `1:${randomBytes(32).toString('base64')}`;
const NEW = `2:${randomBytes(32).toString('base64')}`;

beforeEach(() => vi.stubEnv('CONNECTOR_KEYS', OLD));
afterEach(() => vi.unstubAllEnvs());

it('opens only in the row it was sealed for', () => {
  const value = seal('key', 'row-a');
  expect(open(value, 'row-a')).toBe('key');
  expect(() => open(value, 'row-b')).toThrow();
});

it('refuses a value with any one byte changed', () => {
  const { sealed, keyVersion } = seal('key', 'row');
  const bytes = Buffer.from(sealed, 'base64url');
  for (const index of bytes.keys()) {
    const changed = Buffer.from(bytes);
    changed[index] ^= 1;
    expect(() => open({ sealed: changed.toString('base64url'), keyVersion }, 'row')).toThrow();
  }
});

it('opens an old value after a new key is added, and not once its key is gone', () => {
  const old = seal('key', 'row');
  vi.stubEnv('CONNECTOR_KEYS', `${NEW},${OLD}`);
  expect(open(old, 'row')).toBe('key');
  expect(seal('key', 'row').keyVersion).toBe(2);
  vi.stubEnv('CONNECTOR_KEYS', NEW);
  expect(() => open(old, 'row')).toThrow();
});
