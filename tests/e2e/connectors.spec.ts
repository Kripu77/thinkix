import { expect, test } from '@playwright/test';
import { GITHUB, inDays, signIn } from './helpers/connector-server';

const SIZES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'phone', viewport: { width: 390, height: 780 } },
];

for (const { name, viewport } of SIZES) {
  test.describe(name, () => {
    test.use({ viewport });

    test('connects, cancels, disconnects and gives the keyboard back', async ({ page }) => {
      const server = await signIn(page);
      await page.goto('/connectors');
      const row = page.getByRole('button', { name: /^GitHub/ });
      await page.getByRole('button', { name: 'Connect', exact: true }).click();
      await page.getByRole('button', { name: 'Continue to GitHub' }).click();
      await expect(page.getByText('GitHub wasn’t connected')).toBeVisible();
      await expect(page).toHaveURL('/connectors');

      server.connections = [GITHUB];
      await page.goto('/connectors?connected=github');
      await expect(page.getByText('GitHub is connected')).toBeVisible();
      await expect(page).toHaveURL('/connectors');
      const detail = page.getByRole('dialog');
      await expect(detail.getByText('2 chosen')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(detail).toBeHidden();

      await row.focus();
      await page.keyboard.press('Enter');
      await detail.getByRole('button', { name: 'Disconnect' }).click();
      await expect(detail.getByRole('button', { name: 'Keep' })).toBeFocused();
      await detail.getByRole('button', { name: 'Disconnect' }).click();
      await expect(page.getByText('GitHub is disconnected')).toBeVisible();
      await expect(row).toBeFocused();
      await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
      expect(server.sent).toContain('DELETE /api/connectors/github');
    });

    test('says when a key ends, and connects again in one press', async ({ page }) => {
      const server = await signIn(page, [{ ...GITHUB, endsAt: inDays(1.5) }]);
      await page.goto('/connectors');
      await expect(page.getByText('Ends in 2 days if not used')).toBeVisible();

      server.connections = [{ ...GITHUB, state: 'unused' }];
      await page.reload();
      await expect(page.getByText('Key deleted after 14 days without use')).toBeVisible();
      await page.getByRole('button', { name: 'Connect again' }).click();
      await expect(page.getByText('GitHub wasn’t connected')).toBeVisible();
      expect(server.sent).toContain('POST /api/connectors/github/login');
    });
  });
}

test('asks for repositories when none are chosen', async ({ page }) => {
  await signIn(page, [GITHUB], 0);
  await page.goto('/connectors?connected=github');
  await expect(page.getByRole('link', { name: 'Choose repositories' })).toBeVisible();
});

test('says when the connections did not load, and tries again', async ({ page }) => {
  const server = await signIn(page, [GITHUB]);
  server.hasFailed = true;
  await page.goto('/connectors');
  await expect(page.getByText('Your connections did not load.')).toBeVisible();
  server.hasFailed = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Kripu77 · Read only')).toBeVisible();
});

test('asks a guest to sign in', async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto('/connectors');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
});
