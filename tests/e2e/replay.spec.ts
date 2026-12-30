import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { drag, elementCount, openBoard, pickTool } from './utils';

const PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const KEY = 'phc_test';
const QUESTION = { question: 'Who first?', options: [{ label: 'Globex' }, { label: 'Initech' }] };
const REMOTE_CONFIG = { sessionRecording: { endpoint: '/s/' }, supportedCompression: ['gzip-js'] };

const isGzip = (text: string) => text.startsWith('\x1f\x8b');
const unzip = (text: string) => gunzipSync(Buffer.from(text, 'latin1')).toString();

// PostHog zips the request, then the parts of an event inside it.
const readReplay = (body: Buffer) =>
  JSON.stringify(
    JSON.parse(isGzip(body.toString('latin1')) ? unzip(body.toString('latin1')) : body.toString(), (_, value) =>
      typeof value === 'string' && isGzip(value) ? JSON.parse(unzip(value)) : value,
    ),
  );

test('a session replay has no pictures, drawings, names, answers or room ids', async ({ page }) => {
  const replays: string[] = [];
  await page.addInitScript((key) => {
    Object.assign(window, { process: { env: { NEXT_PUBLIC_POSTHOG_KEY: key } } });
    // PostHog sends nothing for a browser it takes for a bot.
    Object.defineProperties(navigator, { webdriver: { value: false }, userAgentData: { value: undefined } });
  }, KEY);
  await page.route('**/ingest/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/config.js')) {
      const config = { [KEY]: { config: REMOTE_CONFIG, siteApps: [] } };
      return route.fulfill({ contentType: 'text/javascript', body: `_POSTHOG_REMOTE_CONFIG = ${JSON.stringify(config)}` });
    }
    if (pathname.endsWith('/lazy-recorder.js')) {
      return route.fulfill({ path: 'node_modules/posthog-js/dist/lazy-recorder.js' });
    }
    const body = route.request().postDataBuffer();
    if (pathname.endsWith('/s/') && body) replays.push(readReplay(body));
    return route.fulfill({ json: {} });
  });
  await page.route('**/api/agent', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { isConfigured: true } })
      : fulfillUIMessageStream(route, [
          { type: 'start' },
          { type: 'tool-input-available', input: { questions: [QUESTION] }, toolCallId: 'ask', toolName: 'ask' },
          { type: 'finish', finishReason: 'tool-calls' },
        ]),
  );

  await openBoard(page);
  await page.getByRole('button', { name: 'My Board' }).click();
  await page.getByText('New board').click();
  await page.getByRole('dialog').getByRole('textbox').fill('Acme takeover');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Acme takeover' }).click();
  await expect(page.getByRole('button', { name: 'Rename Acme takeover' })).toBeVisible();
  await page.keyboard.press('Escape');

  const choosing = page.waitForEvent('filechooser');
  await pickTool(page, 'Image');
  await (await choosing).setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: Buffer.from(PICTURE, 'base64') });
  await expect.poll(() => elementCount(page)).toBe(1);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 250], [420, 330]);

  await page.getByTestId('agent-toggle').click();
  await page.getByRole('textbox', { name: 'Message Thinkix' }).fill('Salary plan');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Globex' }).check();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await expect(page.getByRole('button', { name: 'Delete Salary plan' })).toBeAttached();
  await expect.poll(() => replays.join()).toContain('Search chats');
  await page.goto('/plan?room=secret-room');
  await page.getByRole('heading', { name: 'Plan and usage' }).click();
  await expect.poll(() => replays.join()).toContain('Usage this month');

  const secrets = [PICTURE, '"class":"board-host-svg"', 'Acme takeover', 'Salary plan', 'Globex', 'secret-room'];
  expect(secrets.filter((secret) => replays.join().includes(secret))).toEqual([]);
});
