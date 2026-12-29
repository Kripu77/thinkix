import { expect, test, type Page } from '@playwright/test';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { openPro } from './helpers/open-pro';
import { openBoard } from './utils';

const WAITING = 'Draw our payment system';

async function payAsSam(page: Page, { isConfirmed }: { isConfirmed: () => boolean }) {
  const sent: string[] = [];
  await openPro(page);
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user: { name: 'Sam', email: 'sam@example.com' } } }),
  );
  await page.route('**/api/account', (route) =>
    route.fulfill({
      json: { hasGitHub: false, isSupporter: false, pro: isConfirmed() ? { source: 'stripe', state: 'active' } : undefined },
    }),
  );
  await page.route('**/api/plan/checkout', (route) => {
    sent.push(route.request().postData() ?? '');
    return route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/?pro=paid")</script>' });
  });
  await page.route('**/api/agent', (route) => {
    if (route.request().method() === 'POST') {
      sent.push(JSON.stringify(route.request().postDataJSON().messages));
      return fulfillUIMessageStream(route, [{ type: 'start' }, { type: 'finish', finishReason: 'stop' }]);
    }
    const usage = isConfirmed() ? { plan: 'pro', usedShare: 0, messagesLeft: 2600 } : { plan: 'free', usedShare: 1, messagesLeft: 0 };
    return route.fulfill({ json: { isConfigured: true, usage } });
  });
  return sent;
}

test('sends the waiting message once Stripe has confirmed the payment', async ({ page }) => {
  let isConfirmed = false;
  const sent = await payAsSam(page, { isConfirmed: () => isConfirmed });
  await openBoard(page);
  await page.getByTestId('agent-toggle').click();
  await page.getByTestId('agent-prompt-textarea').fill(WAITING);
  await page.getByRole('button', { name: 'Get Pro for A$8 a month' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: /Yearly/ }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();

  await expect(page.getByText('Setting up Pro')).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(sent).toEqual([expect.stringContaining('billing=yearly&returnTo=%2F')]);
  isConfirmed = true;
  await expect(page.getByText('Pro is on')).toBeVisible();
  await expect.poll(() => sent.slice(1)).toEqual([expect.stringContaining(WAITING)]);
});

test('lets someone who paid but was signed out sign in, instead of selling Pro again', async ({ page }) => {
  await payAsSam(page, { isConfirmed: () => true });
  let isSignedIn = false;
  await page.route('**/api/auth/get-session', (route) => (isSignedIn ? route.fallback() : route.fulfill({ json: null })));
  await page.goto('/plan?pro=paid');
  await expect(page.getByRole('dialog', { name: 'Sign in to Thinkix' })).toBeVisible();
  isSignedIn = true;
  await page.reload();
  await expect(page.getByText('Pro is on')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('shows nothing of Pro from a link while Pro is closed', async ({ page }) => {
  await page.goto('/pricing?pro=paid');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/Setting up Pro|A\$8/)).toHaveCount(0);
});
