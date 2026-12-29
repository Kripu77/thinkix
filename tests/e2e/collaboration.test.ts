import { expect, test } from '@playwright/test';
import { openAppMenu, openBoard } from './utils';

test('desktop offers collaboration in the top bar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page);
  await expect(page.getByTestId('collaborate-button')).toBeVisible();
});

test('mobile offers collaboration in the app menu instead', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openBoard(page);
  await expect(page.getByTestId('collaborate-button')).toBeHidden();
  await openAppMenu(page);
  await expect(page.getByTestId('app-menu-start-collaboration')).toBeVisible();
});

test('the page that carries a visitor cookie is never kept by a shared cache', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['set-cookie']).toContain('thinkix_visitor=');
  expect(headers['cache-control']).toContain('private');
});

test('starting to share keeps the canvas, copies the link and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The room never answers, so this runs without a Liveblocks account.
  await page.route('**/api/collaboration/auth', () => {});
  await openBoard(page);
  const canvas = await page.locator('.board-host-svg').elementHandle();

  await page.getByTestId('collaborate-button').click();
  await expect(page.getByText('Link copied')).toBeVisible();
  await expect(page).toHaveURL(/\?room=/);
  await expect(page.getByTestId('collaboration-status-text')).toHaveText('Connecting…');
  expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).search).toBe(new URL(page.url()).search);

  await page.getByTestId('collaboration-leave-button').click();
  await expect(page.getByTestId('collaborate-button')).toBeVisible();
  expect(await canvas!.evaluate((node) => node.isConnected)).toBe(true);
});
