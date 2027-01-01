import { expect, test, type Page, type Route } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { GITHUB, signIn } from './helpers/connector-server';
import { createSharedRoom } from './helpers/shared-room';
import { openBoard } from './utils';

const QUESTION = 'Draw my open issues';
const GUIDE = 'https://menus.example/guide';
const ISSUES = 'https://github.com/Kripu77/thinkix/issues';
const PHONE = { width: 390, height: 780 };
const PIECES = {
  list: 'The assistant can use',
  lines: 'Your question will be waiting here.',
  catalog: 'get_repository_tree',
  detail: 'always allow choices are deleted straight',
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

const createCall = (toolName: string, input: object): UIMessageChunk =>
  ({ type: 'tool-input-available', input, toolCallId: crypto.randomUUID(), toolName });
const call = (toolName: string, input: object) => step(createCall(toolName, input));

const LIST_ISSUES = call('use_connector', { tool: 'github/list_issues', input: { owner: 'Kripu77', repo: 'thinkix' } });

const describeIssue = (title: string) => ({ method: 'create', owner: 'Kripu77', repo: 'thinkix', title });
const openIssue = (title: string) => createCall('use_connector', { tool: 'github/issue_write', input: describeIssue(title) });
const WRITER = { ...GITHUB, access: 'write' as const };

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

async function askAgain(page: Page) {
  await prompt(page).fill(QUESTION);
  await prompt(page).press('Enter');
}

async function askAssistant(page: Page) {
  await page.getByTestId('agent-toggle').click();
  await askAgain(page);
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
  expect(bodies[3]).toContain('thinkix/issues/84');
  expect(server.sent.filter((line) => line.startsWith('POST'))).toEqual(['POST /api/connectors/github/call']);
  expect(await listLoaded()).toEqual(['list', 'lines', 'catalog']);
  expect(new Set(addresses).size).toBe(addresses.length);

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(messages).toContainText('Read the issues in Kripu77/thinkix');
  expect(server.sent.filter((line) => line.startsWith('POST'))).toHaveLength(1);
});

test('keeps the question while the person connects', async ({ page }) => {
  await page.setViewportSize(PHONE);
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

test('asks to connect again after 14 days, and a guest to sign in first', async ({ page }) => {
  const server = await signIn(page, [{ ...GITHUB, state: 'unused' }]);
  server.answer = { reason: 'needs-login' };
  const bodies = await answerWith(page, [LIST_ISSUES, say('Connect it again.'), LIST_ISSUES, say('Sign in first.')]);
  const list = Promise.withResolvers<void>();
  await page.route('**/api/connectors', (route) => list.promise.then(() => route.fallback()));
  await openBoard(page);
  await askAssistant(page);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(prompt(page)).toHaveValue(QUESTION);
  await prompt(page).press('Enter');
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  expect(bodies).toEqual([]);
  list.resolve();
  await expect(page.getByTestId('connect-card').getByRole('button', { name: 'Connect again' })).toBeVisible();
  expect(bodies[0]).toContain('github (needs connecting again)');

  const answerAsGuest = (route: Route) => route.fulfill({ json: null });
  await page.route('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await askAssistant(page);
  await page.getByRole('button', { name: 'Connect GitHub' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in to Thinkix' })).toBeVisible();

  await page.unroute('**/api/auth/get-session', answerAsGuest);
  await page.reload();
  await expect(page.getByText('GitHub wasn’t connected').last()).toBeVisible();
  expect(server.sent).toContain('POST /api/connectors/github/login');
  await expect(prompt(page)).toHaveValue(QUESTION);
});

test.describe('writing on a phone', () => {
  test.use({ viewport: PHONE });

  test('shows a card for each write, and sends only what the person agreed to', async ({ page }) => {
    const server = await signIn(page, [WRITER]);
    const bodies = await answerWith(page, [step(openIssue('One'), openIssue('Two')), say('Opened one.')]);
    await openBoard(page);
    await askAssistant(page);

    const cards = page.getByTestId('write-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText('Always allow covers opening and editing issues, on shared boards too.');
    await expect(cards.first()).toContainText('RepositoryKripu77/thinkix');
    await expect(cards.first().getByRole('button', { name: 'Don’t open' })).toBeFocused();
    await cards.first().getByRole('button', { name: 'Don’t open' }).click();
    await expect(cards).toHaveCount(1);
    expect(server.written).toEqual([]);

    await cards.getByRole('button', { name: 'Open issue' }).click();
    const messages = page.getByTestId('agent-message-list');
    await expect(messages).toContainText('Opened one.');
    await expect(messages).toContainText('You said no, so nothing was sent');
    expect(server.written).toEqual([describeIssue('Two')]);
    expect(bodies).toHaveLength(2);
    await messages.getByRole('button', { name: 'Opened issue 84 in Kripu77/thinkix' }).click();
    await expect(messages.getByRole('definition').filter({ hasText: 'Two' })).toBeVisible();
  });

  test('always allows an action until it is taken back, on a shared board too', async ({ page }) => {
    const server = await signIn(page, [WRITER]);
    await answerWith(page, [
      step(openIssue('One')),
      say('First.'),
      step(openIssue('Two')),
      say('Second.'),
      step(openIssue('Three')),
      say('Third.'),
    ]);
    await createSharedRoom().join(page);
    await page.goto('/?room=team');
    await expect(page.locator('[data-board="true"]')).toBeVisible();
    await askAssistant(page);
    const share = page.getByTestId('share-card');
    const write = page.getByTestId('write-card');
    await expect(share).toContainText('Use your GitHub on this shared board?');
    await share.getByRole('button', { name: 'Use GitHub' }).click();
    await write.getByRole('button', { name: 'Always allow' }).click();
    const messages = page.getByTestId('agent-message-list');
    await expect(messages).toContainText('First.');
    await expect(messages).toContainText('Won’t ask for this again, on shared boards too');

    await askAgain(page);
    await expect(messages).toContainText('Second.');
    expect(server.written).toHaveLength(2);

    await messages.getByRole('button', { name: 'Undo' }).click();
    await expect(messages).toContainText('It asks first again');
    await askAgain(page);
    await expect(share).toHaveCount(0);
    await write.getByRole('button', { name: 'Don’t open' }).click();
    await expect(messages).toContainText('Third.');
    expect(server.written).toHaveLength(2);
  });
});

test('sends nothing after Stop or a reload while a card waits', async ({ page }) => {
  const server = await signIn(page, [WRITER]);
  await answerWith(page, [step(openIssue('One')), step(openIssue('Two')), say('Done.')]);
  await openBoard(page);
  await askAssistant(page);
  const card = page.getByTestId('write-card');
  await expect(card).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(card).toHaveCount(0);

  await askAgain(page);
  await expect(card).toBeVisible();
  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(page.getByTestId('agent-message-list')).toContainText(QUESTION);
  await expect(card).toHaveCount(0);
  expect(server.written).toEqual([]);
});

test('offers to change a read only app from the chat', async ({ page }) => {
  const server = await signIn(page, [GITHUB]);
  server.answer = { reason: 'read-only' };
  await answerWith(page, [step(openIssue('One')), say('It is read only.')]);
  await openBoard(page);
  await askAssistant(page);
  const card = page.getByTestId('access-card');
  await card.getByRole('button', { name: 'Change access' }).click();
  const detail = page.getByRole('dialog', { name: 'GitHub' });
  await detail.getByRole('radio', { name: 'Read and write' }).click();
  await detail.getByRole('button', { name: 'Save' }).click();
  await expect(detail).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('agent-message-list')).toContainText('GitHub was set to read only');
  expect(server.connections[0].access).toBe('write');
});

test('shows where a drawing and a reply came from', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, [GITHUB]);
  await answerWith(page, [
    LIST_ISSUES,
    step(
      { type: 'tool-input-available', input: { query: 'menus' }, toolCallId: 'search', toolName: 'web_search' },
      { type: 'tool-output-available', toolCallId: 'search', output: { query: 'menus', count: 1, results: [{ title: 'Menus', url: GUIDE, summary: '' }] } },
      createCall('draw', { drawing: `flow\n  a: Menu closes {@${ISSUES}/84}\n  b: Made up {@${ISSUES}/999}\n  c: Good menus {@${GUIDE}}` }),
    ),
    say(`Start with [the menu](@${ISSUES}/84), not [this](@${ISSUES}/999). See [the guide](@${GUIDE}).`),
  ]);
  await openBoard(page);
  await askAssistant(page);

  const address = `${ISSUES}/84`;
  const messages = page.getByTestId('agent-message-list');
  const chips = messages.locator('p').getByRole('link');
  await expect(chips).toHaveText(['the menu', 'the guide']);
  await expect(chips.first()).toHaveAttribute('href', address);
  await expect(chips.last()).toHaveAttribute('href', GUIDE);
  await expect(messages).toContainText('not this.');

  await expect(page.locator('[data-link]')).toHaveCount(2);
  const mark = page.locator('[data-link]').first();
  await expect(mark).toHaveCSS('background-image', /^url\("data:image\/png/);
  await page.getByTestId('agent-toggle').click();
  await mark.click();
  await expect(page.getByRole('dialog', { name: 'Link' }).getByRole('link', { name: 'Open' })).toHaveAttribute('href', address);
});
