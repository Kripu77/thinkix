import { expect, test, type Page, type Route } from '@playwright/test';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { openPro } from './helpers/open-pro';
import { openBoard } from './utils';

const SESSION = '**/api/auth/get-session';
const WAITING = 'Draw our payment system';

async function showPlan(page: Page, { isPro }: { isPro: boolean }) {
  const usage = isPro ? { plan: 'pro', usedShare: 0, messagesLeft: 2600 } : { plan: 'free', usedShare: 1, messagesLeft: 0 };
  await page.route('**/api/agent', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { isConfigured: true, usage } }) : route.fallback(),
  );
  const pro = isPro ? { source: 'stripe', state: 'active' } : undefined;
  await page.route('**/api/account', (route) => route.fulfill({ json: { hasGitHub: false, isSupporter: false, pro } }));
}

async function payAsSam(page: Page) {
  const sent: string[] = [];
  await openPro(page);
  await page.route(SESSION, (route) =>
    route.fulfill({ json: { user: { id: 'sam', name: 'Sam', email: 'sam@example.com' } } }),
  );
  await page.route('**/api/plan/checkout', (route) => {
    sent.push(route.request().postData() ?? '');
    return route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/?pro=paid")</script>' });
  });
  await page.route('**/api/agent', (route) => {
    sent.push(JSON.stringify(route.request().postDataJSON().messages));
    return fulfillUIMessageStream(route, [{ type: 'start' }, { type: 'finish', finishReason: 'stop' }]);
  });
  return sent;
}

test('sends the waiting message once Stripe has confirmed the payment', async ({ page }) => {
  const sent = await payAsSam(page);
  await showPlan(page, { isPro: false });
  await openBoard(page);
  await page.getByTestId('agent-toggle').click();
  await page.getByTestId('agent-prompt-textarea').fill(WAITING);
  await page.getByRole('button', { name: 'Get Pro for A$8 a month' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: /Yearly/ }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();

  await expect(page.getByText('Setting up Pro')).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(sent).toEqual([expect.stringContaining('billing=yearly&returnTo=%2F')]);
  await showPlan(page, { isPro: true });
  await expect(page.getByText('Pro is on')).toBeVisible();
  await expect.poll(() => sent.slice(1)).toEqual([expect.stringContaining(WAITING)]);
  await expect(page.getByRole('dialog', { name: 'Welcome to Pro' })).toHaveCount(0);
});

test('lets someone who paid but was signed out sign in, instead of selling Pro again', async ({ page }) => {
  await payAsSam(page);
  await showPlan(page, { isPro: true });
  const answerAsGuest = (route: Route) => route.fulfill({ json: null });
  await page.route(SESSION, answerAsGuest);
  await page.goto('/plan?pro=paid');
  await expect(page.getByRole('dialog', { name: 'Sign in to Thinkix' })).toBeVisible();
  await page.unroute(SESSION, answerAsGuest);
  await page.reload();
  const welcome = page.getByRole('dialog', { name: 'Welcome to Pro' });
  await expect(welcome).toContainText('2,600 messages a month');
  await expect(page.getByText('Setting up Pro')).toHaveCount(0);
  await welcome.getByRole('link', { name: 'Start drawing' }).click();
  await expect(page).toHaveURL('/');
  await expect(welcome).toHaveCount(0);
});

test('shows nothing of Pro from a link while Pro is closed', async ({ page }) => {
  await page.goto('/pricing?pro=paid');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/Setting up Pro|A\$8/)).toHaveCount(0);
});
