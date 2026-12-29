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
