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
