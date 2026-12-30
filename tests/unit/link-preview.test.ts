// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/link-preview/route';

const { outside } = vi.hoisted(() => ({ outside: vi.fn<typeof fetch>() }));
vi.mock('guarded-fetch', () => ({ createGuardedFetch: () => outside }));

const ask = (body: unknown, origin = 'https://thinkix.test') =>
  POST(
    new Request('https://thinkix.test/api/link-preview', {
      method: 'POST',
      headers: { origin, host: 'thinkix.test' },
      body: JSON.stringify(body),
    }),
  );
const preview = async (url: string) => (await ask({ url })).json();

const html = (body: BodyInit, headers = {}) => new Response(body, { headers: { 'content-type': 'text/html', ...headers } });
const serve = (pages: Record<string, () => Response>) =>
  outside.mockImplementation(async (input) => pages[String(input)]?.() ?? new Response(null, { status: 404 }));
const ICON = () => new Response('png', { headers: { 'content-type': 'image/png' } });
const ICON_URL = `data:image/png;base64,${btoa('png')}`;

afterEach(() => {
  outside.mockReset();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it.each(['http://localhost/', 'http://169.254.169.254/latest/meta-data/'])('never asks for %s, given or redirected to', async (url) => {
  expect(await preview(url)).toEqual({});
  expect(outside).not.toHaveBeenCalled();

  serve({ 'https://example.com/': () => new Response(null, { status: 302, headers: { location: url } }) });
  expect(await preview('https://example.com/')).toEqual({});
  expect(outside).toHaveBeenCalledOnce();
});

it('reads the title and the icon that fits best', async () => {
  serve({
    'https://example.com/a': () =>
      html(`<!doctype html><svg><title>Logo</title></svg><title>\n Tom &amp; Jerry </title>
        <link rel="shortcut icon" href="/big.png" sizes="192x192"><link rel="icon" href="small.png" sizes="32x32">`),
    'https://example.com/small.png': ICON,
  });
  expect(await preview('https://example.com/a')).toEqual({ title: 'Tom & Jerry', icon: ICON_URL });
});

it.each<[string, () => Response, object]>([
  ['a refusal', () => new Response('<title>No</title>', { status: 403, headers: { 'content-type': 'text/html' } }), { icon: ICON_URL }],
  ['a PDF', () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }), { icon: ICON_URL }],
  ['a title past the first 512 KB', () => html(`<!--${'x'.repeat(512 * 1024)}--><title>Late</title>`), { icon: ICON_URL }],
  ['another alphabet', () => html(new Uint8Array([...Buffer.from('<meta charset="shift_jis"><title>'), 0x93, 0xfa, 0x96, 0x7b])), { title: '日本', icon: ICON_URL }],
])('answers for %s', async (_name, page, expected) => {
  serve({ 'https://example.com/': page, 'https://example.com/favicon.ico': ICON });
  expect(await preview('https://example.com/')).toEqual(expected);
});

const VIDEO = 'https://youtu.be/YE7VzlLtp-4?t=5';
const OEMBED = `https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: VIDEO })}`;

it.each<[number, object]>([
  [200, { title: 'Big Buck Bunny' }],
  [401, { title: 'The page', icon: ICON_URL, problem: 'embedding' }],
  [403, { title: 'The page', icon: ICON_URL, problem: 'private' }],
  [404, { title: 'The page', icon: ICON_URL, problem: 'gone' }],
  [500, {}],
])('asks YouTube about a video, and reads a %i', async (status, expected) => {
  serve({
    [OEMBED]: () => new Response(JSON.stringify({ title: 'Big Buck Bunny' }), { status }),
    [VIDEO]: () => html('<title>The page</title>'),
    'https://youtu.be/favicon.ico': ICON,
  });
  expect(await preview(VIDEO)).toEqual(expected);
});

it.each([
  ['tags that never close', '<div>'.repeat(100_000)],
  ['thousands of attributes', `<a ${Array.from({ length: 80_000 }, (_, index) => `a${index}`).join(' ')}>`],
])('stays quick on %s', async (_name, page) => {
  serve({ 'https://example.com/': () => html(`<title>Slow</title>${page}`) });
  const startedAt = performance.now();
  expect(await preview('https://example.com/')).toEqual({ title: 'Slow' });
  expect(performance.now() - startedAt).toBeLessThan(2000);
});

it('never writes the address down when a page fails', async () => {
  const log = vi.spyOn(console, 'error');
  outside.mockRejectedValue(new Error('https://example.com/secret'));
  expect(await preview('https://example.com/secret')).toEqual({});
  expect(log).not.toHaveBeenCalled();
});

it('refuses other sites, other schemes, and a live site without a limiter', async () => {
  expect((await ask({ url: 'https://example.com/' }, 'https://evil.example')).status).toBe(403);
  expect((await ask({ url: 'ftp://example.com/' })).status).toBe(400);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VISITOR_SECRET', 'only-for-a-test-of-this-one-route');
  expect((await ask({ url: 'https://example.com/' })).status).toBe(503);
  expect(outside).not.toHaveBeenCalled();
});
