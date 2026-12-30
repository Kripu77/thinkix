import { expect, test } from '@playwright/test';
import { openAppMenu, openBoard } from './utils';

test('paints the saved theme before any app code runs', async ({ page }) => {
  await openBoard(page);
  await openAppMenu(page);
  await page.getByTestId('app-menu-theme-trigger').press('ArrowRight');
  await page.getByTestId('app-menu-theme-dark').click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 10, 15)');

  await page.route('**/*.js*', (route) => route.abort());
  await page.reload();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 10, 15)');
});

test('dialogs on a dark page are dark too, and the board gets its own theme back', async ({ page }) => {
  const nightBlack = 'rgb(9, 10, 15)';
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto('/plan');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', 'rgb(24, 27, 38)');
  await page.keyboard.press('Escape');

  await expect(page.locator('body')).toHaveCSS('background-color', nightBlack);
  await page.getByRole('link', { name: 'Back to the board' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('a side menu stays open and in reach of a mouse in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user: { name: 'Bartholomew Featherstonehaugh', email: 'bart@example.com' } } }),
  );
  await page.route('**/api/account', (route) => route.fulfill({ json: { hasGitHub: true, isSupporter: true } }));
  await openBoard(page);
  await openAppMenu(page);
  await expect(page.getByTestId('app-menu-account-trigger')).toContainText('Supporter');
  await page.getByTestId('app-menu-theme-trigger').click();
  const dark = page.getByTestId('app-menu-theme-dark');
  await expect(dark).toBeInViewport({ ratio: 1 });
  const box = (await dark.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('html')).toHaveClass(/dark/);
});
