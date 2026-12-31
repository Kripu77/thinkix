import { expect, test, type Page, type Route } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { GITHUB, signIn } from './helpers/connector-server';
import { openBoard } from './utils';

const QUESTION = 'Draw my open issues';
const PIECES = {
  list: 'The assistant can use',
  lines: 'Your question will be waiting here.',
  catalog: 'get_repository_tree',
  detail: 'Our copy of the key is deleted straight away.',
};

const step = (...parts: UIMessageChunk[]): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  ...parts,
  { type: 'finish-step' },
  { type: 'finish', finishReason: parts[0].type === 'text-start' ? 'stop' : 'tool-calls' },
];

const say = (text: string) =>
  step({ type: 'text-start', id: 'text' }, { type: 'text-delta', delta: text, id: 'text' }, { type: 'text-end', id: 'text' });

const call = (toolName: string, input: object) =>
  step({ type: 'tool-input-available', input, toolCallId: crypto.randomUUID(), toolName });

const LIST_ISSUES = call('use_connector', { tool: 'github/list_issues', input: { owner: 'Kripu77', repo: 'thinkix' } });

async function answerWith(page: Page, replies: UIMessageChunk[][]) {
  const bodies: string[] = [];
  await page.route('**/api/agent', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { isConfigured: true } });
    bodies.push(route.request().postData() ?? '');
    return fulfillUIMessageStream(route, replies[bodies.length - 1]);
  });
  return bodies;
}

const prompt = (page: Page) => page.getByTestId('agent-prompt-textarea');

async function askAssistant(page: Page) {
  await page.getByTestId('agent-toggle').click();
  await prompt(page).fill(QUESTION);
  await page.getByTestId('agent-send-button').click();
}

test('loads each part once, on first use, and reads from the app', async ({ page }) => {
  const scripts: Promise<string>[] = [];
  const addresses: string[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() !== 'script') return;
    addresses.push(response.url());
    scripts.push(response.text());
  });
  const listLoaded = async () => {
    const texts = await Promise.all(scripts);
    return Object.entries(PIECES).flatMap(([name, words]) => (texts.some((text) => text.includes(words)) ? name : []));
  };
  const server = await signIn(page, [GITHUB]);
  const bodies = await answerWith(page, [
    call('run', { command: 'ls connectors' }),
    call('run', { command: 'cat connectors/github' }),
    LIST_ISSUES,
    say('You have one.'),
  ]);
  await openBoard(page);
  await page.waitForLoadState('networkidle');
  expect(await listLoaded()).toEqual([]);
  expect(server.sent).toEqual([]);

  await page.getByTestId('agent-toggle').click();
  await expect.poll(() => server.sent).toEqual(['GET /api/connectors']);
  await page.getByRole('button', { name: 'Connectors', exact: true }).click();
  const list = page.getByRole('dialog', { name: 'Connectors' });
  await expect(list.getByRole('listitem')).toHaveText('GitHubRead only');
  await expect(list.getByRole('link', { name: 'Manage connectors' })).toHaveAttribute('href', '/connectors');
  await page.keyboard.press('Escape');

  await prompt(page).fill(QUESTION);
  await page.getByTestId('agent-send-button').click();
  const messages = page.getByTestId('agent-message-list');
  await expect(messages).toContainText('You have one.');
  await expect(messages).toContainText('Read the issues in Kripu77/thinkix');
  await expect(messages).toContainText('Looked up what GitHub can do');
  await expect(messages).not.toContainText('Looked at your connected apps');
  expect(bodies[0]).toContain('"connectors":["github (read only)"]');
  expect(bodies[3]).toContain('Issue 84');
  expect(server.sent.filter((line) => line.startsWith('POST'))).toEqual(['POST /api/connectors/github/call']);
  expect(await listLoaded()).toEqual(['list', 'lines', 'catalog']);
  expect(new Set(addresses).size).toBe(addresses.length);

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(messages).toContainText('Read the issues in Kripu77/thinkix');
  expect(server.sent.filter((line) => line.startsWith('POST'))).toHaveLength(1);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 780 }]) {
  test(`keeps the question while the person connects, at ${viewport.width} pixels`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const server = await signIn(page);
    server.answer = { reason: 'not-found' };
    await answerWith(page, [LIST_ISSUES, LIST_ISSUES, say('GitHub isn’t connected yet.')]);
    await openBoard(page);
    await askAssistant(page);

    const card = page.getByTestId('connect-card');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('GitHub isn’t connected');
    await card.getByRole('button', { name: 'Connect GitHub' }).click();
    await expect(page.getByText('GitHub wasn’t connected').last()).toBeVisible();
    await expect(prompt(page)).toHaveValue(QUESTION);

    server.connections = [GITHUB];
    await page.goto('/?connected=github');
    await expect(page.getByText('Your question is ready to send.')).toBeVisible();
    await expect(prompt(page)).toHaveValue(QUESTION);
    await expect(page).toHaveURL('/');
    await expect(card).toHaveCount(0);
  });
}

test('asks to connect again after 14 days, and a guest to sign in first', async ({ page }) => {
  const server = await signIn(page, [{ ...GITHUB, state: 'unused' }]);
  server.answer = { reason: 'needs-login' };
  const bodies = await answerWith(page, [LIST_ISSUES, say('Connect it again.'), LIST_ISSUES, say('Sign in first.')]);
  await openBoard(page);
  await askAssistant(page);
  await expect(page.getByTestId('connect-card').getByRole('button', { name: 'Connect again' })).toBeVisible();
  expect(bodies[0]).toContain('github (needs connecting again)');

  const answerAsGuest = (route: Route) => route.fulfill({ json: null });
  await page.route('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await askAssistant(page);
  await page.getByRole('button', { name: 'Connect GitHub' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in to connect GitHub' })).toBeVisible();

  await page.unroute('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await expect(page.getByText('GitHub wasn’t connected').last()).toBeVisible();
  expect(server.sent).toContain('POST /api/connectors/github/login');
  await expect(prompt(page)).toHaveValue(QUESTION);
});
