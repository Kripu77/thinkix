import { NextRequest } from 'next/server';
import { unstable_doesMiddlewareMatch as runsOn } from 'next/experimental/testing/server';
import { expect, it } from 'vitest';
import { config, proxy } from '@/proxy';

it.each([
  ['/', null],
  ['/plan', null],
  ['/?room=team', 'noindex'],
  ['/?utm_source=mail&room=team', 'noindex'],
  ['/plan?room=team', 'noindex'],
  ['/pricing?room=team', 'noindex'],
])('answers %s with X-Robots-Tag %s', (path, tag) => {
  const url = `http://localhost${path}`;
  expect(runsOn({ config, url })).toBe(true);
  expect(proxy(new NextRequest(url)).headers.get('X-Robots-Tag')).toBe(tag);
});
