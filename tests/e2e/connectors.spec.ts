import { expect, test, type Page, type Route } from '@playwright/test';
import { GITHUB, inDays, signIn } from './helpers/connector-server';

const SIZES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'phone', viewport: { width: 390, height: 780 } },
];

const findRow = (page: Page, app: string) => page.getByRole('listitem').filter({ hasText: app });
const findConnect = (page: Page, app = 'GitHub') => findRow(page, app).getByRole('button', { name: 'Connect', exact: true });

for (const { name, viewport } of SIZES) {
  test.describe(name, () => {
    test.use({ viewport });

    test('connects, cancels, disconnects and gives the keyboard back', async ({ page }) => {
      const server = await signIn(page);
      await page.goto('/connectors');
      const row = page.getByRole('button', { name: /^GitHub/ });
      await findConnect(page).click();
      await page.getByRole('button', { name: 'Continue to GitHub' }).click();
      await expect(page.getByText('GitHub wasn’t connected')).toBeVisible();
      await expect(page).toHaveURL('/connectors');

      server.connections = [GITHUB];
      await page.goto('/connectors?connected=github');
      await expect(page.getByText('GitHub is connected')).toBeVisible();
      await expect(page).toHaveURL('/connectors');
      const detail = page.getByRole('dialog');
      await expect(detail.getByText('thinkix and 1 more')).toBeVisible();
      await expect(detail.getByRole('link', { name: 'Ask the assistant' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(detail).toBeHidden();

      await row.focus();
      await page.keyboard.press('Enter');
      await detail.getByRole('button', { name: 'Disconnect' }).click();
      await expect(detail.getByRole('button', { name: 'Keep' })).toBeFocused();
      await detail.getByRole('button', { name: 'Disconnect' }).click();
      await expect(page.getByText('GitHub is disconnected')).toBeVisible();
      await expect(row).toBeFocused();
      await expect(findConnect(page)).toBeVisible();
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

test('a choice made for one app is not carried over to the next', async ({ page }) => {
  await page.setViewportSize(SIZES[1].viewport);
  await signIn(page);
  await page.goto('/connectors');
  await findConnect(page, 'Linear').click();
  await page.getByRole('radio', { name: 'Read and write' }).click();
  await page.keyboard.press('Escape');
  await findConnect(page, 'Notion').click();
  await expect(page.getByRole('button', { name: 'Continue to Notion' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Read only' })).toBeChecked();
});

test('goes back to Linear to change what it may do, and asks it for no repositories', async ({ page }) => {
  const server = await signIn(page, [{ ...GITHUB, connector: 'linear', accountName: 'Sam' }]);
  await page.goto('/connectors');
  await page.getByRole('button', { name: /^Linear/ }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByText('Every team you can see')).toBeVisible();
  await detail.getByRole('radio', { name: 'Read and write' }).click();
  await detail.getByRole('button', { name: 'Continue to Linear' }).click();
  await expect(page).toHaveURL(/connectors/);
  await expect.poll(() => server.sent).toContain('POST /api/connectors/linear/login');
  expect(server.sent).not.toContain('GET /api/connectors/linear');
  expect(server.sent.filter((sent) => sent.startsWith('PATCH'))).toEqual([]);
});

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

test('carries on to GitHub once a guest has signed in, but not after they changed their mind', async ({ page }) => {
  await signIn(page);
  const answerAsGuest = (route: Route) => route.fulfill({ json: null });
  await page.route('**/api/auth/get-session', answerAsGuest);
  await page.goto('/connectors');
  const press = () => findConnect(page).click();
  const signingIn = page.getByRole('dialog', { name: 'Sign in to connect GitHub' });
  await press();
  await page.keyboard.press('Escape');
  await expect(signingIn).toBeHidden();
  await page.unroute('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await expect(findConnect(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.route('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await press();
  await expect(signingIn).toBeVisible();
  await page.unroute('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue to GitHub' })).toBeFocused();
});

test('opens the assistant from a new connection', async ({ page }) => {
  await signIn(page, [GITHUB]);
  await page.goto('/connectors?connected=github');
  await page.getByRole('link', { name: 'Ask the assistant' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('agent-prompt-textarea')).toBeVisible();
});

for (const { name, viewport } of SIZES) {
  test.describe(`access on ${name}`, () => {
    test.use({ viewport });

    test('changes at once, and going back to read only forgets always allow', async ({ page }) => {
      const server = await signIn(page, [GITHUB]);
      await page.goto('/connectors');
      const row = page.getByRole('button', { name: /^GitHub/ });
      const detail = page.getByRole('dialog');
      await row.click();
      await expect(detail.getByRole('switch')).toHaveCount(0);
      await detail.getByRole('radio', { name: 'Read and write' }).click();
      await detail.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText('Kripu77 · Read and write')).toBeVisible();

      await row.click();
      const always = detail.getByRole('switch', { name: 'Always allow: Open or edit an issue' });
      await always.click();
      await expect(always).toBeChecked();
      expect(server.connections[0].alwaysAllowed).toEqual(['issue_write']);

      await detail.getByRole('radio', { name: 'Read only' }).click();
      await expect(detail.getByRole('switch')).toHaveCount(0);
      await detail.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText('Kripu77 · Read only')).toBeVisible();
      expect(server.connections[0].alwaysAllowed).toEqual([]);
    });
  });
}
