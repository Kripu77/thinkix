import { expect, test } from '@playwright/test';
import { openBoard } from './utils';

const KEY = 'phc_test';
const CONFIG = { [KEY]: { config: { sessionRecording: { endpoint: '/s/' } }, siteApps: [] } };

test('never records a visit, even when PostHog is set to', async ({ page }) => {
  const paths: string[] = [];
  await page.addInitScript((key) => {
    Object.assign(window, { process: { env: { NEXT_PUBLIC_POSTHOG_KEY: key } } });
    // PostHog sends nothing for a browser it takes for a bot.
    Object.defineProperties(navigator, { webdriver: { value: false }, userAgentData: { value: undefined } });
  }, KEY);
  await page.route('**/ingest/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    paths.push(pathname);
    if (!pathname.endsWith('/config.js')) return route.fulfill({ json: {} });
    return route.fulfill({ contentType: 'text/javascript', body: `_POSTHOG_REMOTE_CONFIG = ${JSON.stringify(CONFIG)}` });
  });

  await openBoard(page);
  await page.getByRole('button', { name: 'My Board' }).click();
  await expect.poll(() => paths.some((path) => path.endsWith('/e/')), { timeout: 15_000 }).toBe(true);
  expect(paths.filter((path) => /recorder|\/s\/$/.test(path))).toEqual([]);
});
