import { expect, test as base, type Page } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { fakeLiveblocks, openRoom } from './helpers/liveblocks';
import { PAUSE, startReplyServer, type Script } from './helpers/reply-server';
import { drag, elementCount, openBoard, pickTool, readTable, savedBoards, switchBoard } from './utils';

const LINE = 'How a new customer signs up';
const DRAWING = 'flow\n  a: Start\n  b: Done\n  a -> b\n';

const step = (finishReason: 'stop' | 'tool-calls', ...chunks: Script): Script => [
  { type: 'start' },
  { type: 'start-step' },
  ...chunks,
  { type: 'finish-step' },
  { type: 'finish', finishReason },
];
const say = (delta: string) =>
  step('stop', { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta }, { type: 'text-end', id: 't' });
const startDrawing: UIMessageChunk[] = [
  { type: 'tool-input-start', toolCallId: 'draw', toolName: 'draw' },
  { type: 'tool-input-delta', toolCallId: 'draw', inputTextDelta: JSON.stringify({ drawing: DRAWING }).slice(0, -2) },
];
const endDrawing: UIMessageChunk = { type: 'tool-input-available', toolCallId: 'draw', toolName: 'draw', input: { drawing: DRAWING } };
const askQuestion: UIMessageChunk = {
  type: 'tool-input-available',
  toolCallId: 'ask',
  toolName: 'ask',
  input: { questions: [{ question: 'Who is it for?', options: [{ label: 'Customers' }, { label: 'The team' }] }] },
};

type ReplyServer = Awaited<ReturnType<typeof startReplyServer>>;

const test = base.extend<{ serve: (...steps: Script[]) => Promise<ReplyServer> }>({
  serve: async ({ context }, provide) => {
    const servers: ReplyServer[] = [];
    await provide(async (...steps) => {
      const server = await startReplyServer(context, (count) => steps[count - 1]);
      servers.push(server);
      return server;
    });
    servers.forEach((server) => server.close());
  },
});

const box = (page: Page) => page.getByTestId('first-visit');
const line = (page: Page) => box(page).getByRole('textbox', { name: 'What do you want to map out?' });
const ask = (page: Page) => page.getByTestId('agent-toggle');
const quietReply = (page: Page) => page.getByTestId('quiet-reply');
const todaysButton = (page: Page) => page.getByRole('button', { name: 'Start from a template', exact: true });
const chat = (page: Page) => page.getByTestId('agent-pane');
const expectChatClosed = (page: Page) => expect(chat(page)).toHaveAttribute('inert');

async function sendLine(page: Page) {
  await line(page).fill(LINE);
  await page.keyboard.press('Enter');
}

test('draws a typed line with the chat closed, says the reply once, and never comes back', async ({ page, serve }) => {
  const server = await serve(step('tool-calls', PAUSE, ...startDrawing, PAUSE, endDrawing), say('Here are **two** steps.'));
  await openBoard(page);
  await sendLine(page);

  await expect(box(page).getByRole('status')).toHaveText('Thinking');
  await expect(line(page)).toHaveValue(LINE);
  await expect(ask(page)).toHaveText('Ask');
  await expect.poll(() => server.requests.length).toBe(1);
  server.release();
  await expect(box(page)).toHaveCount(0);
  await expect(ask(page)).toHaveText('Drawing');
  await expect(page.getByTestId('ask-stop')).toBeVisible();
  await expectChatClosed(page);
  server.release();

  await expect(quietReply(page)).toContainText('Here are two steps.');
  await expect(ask(page)).toHaveText('Ask');
  await expectChatClosed(page);
  expect(server.requests).toHaveLength(2);
  expect(JSON.stringify(server.requests[0].messages)).toContain(LINE);
  await expect.poll(() => elementCount(page)).toBe(3);
  await page.mouse.click(200, 600);
  await expect(quietReply(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => elementCount(page)).toBe(0);
  await expect(todaysButton(page)).toBeVisible();
  await expect.poll(async () => (await savedBoards(page))[0].elements).toEqual([]);
  await page.reload();
  await expect(todaysButton(page)).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});

test('gives a refused line back with the time it works again, and an example still draws without the AI', async ({ page }) => {
  const posts: string[] = [];
  await page.route('**/api/agent', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { isConfigured: true } });
    posts.push(route.request().postData()!);
    return route.fulfill({ status: 429, headers: { 'Retry-After': String(5 * 3600) }, body: 'Today’s limit for everyone is used up.' });
  });
  await openBoard(page);
  await sendLine(page);

  const hour = await page.evaluate(() => new Date(Date.now() + 5 * 3600 * 1000).toLocaleTimeString([], { hour: 'numeric' }).match(/\d+/)![0]);
  await expect(box(page).getByRole('alert')).toContainText(`It’s back at ${hour}`);
  await expect(line(page)).toHaveValue(LINE);
  await expect(line(page)).toBeEditable();
  await expectChatClosed(page);

  await box(page).getByRole('button', { name: 'Rent or buy' }).click();
  await expect(quietReply(page)).toContainText('That’s an example.');
  await expect(page.locator('.board-host-svg')).toContainText('Deposit saved?');
  expect(posts).toHaveLength(1);
  expect(await readTable(page, 'chats')).toEqual([]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => elementCount(page)).toBe(0);
});

test('leaves the keyboard to the board, hides for a tool and keeps the words', async ({ page, serve }) => {
  await serve();
  await openBoard(page);
  await expect(line(page)).not.toBeFocused();
  await line(page).fill('Half a thought');
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await expect(box(page)).toHaveCount(0);
  await page.keyboard.press('v');
  await expect(line(page)).toHaveValue('Half a thought');
  await page.keyboard.press('r');
  await drag(page, [300, 300], [420, 380]);
  await expect.poll(() => elementCount(page)).toBe(1);
  await page.keyboard.press('Delete');
  await expect.poll(() => elementCount(page)).toBe(0);
  await expect(todaysButton(page)).toBeVisible();
});

test('stops from the box before anything is drawn, and from Ask after', async ({ page, serve }) => {
  const server = await serve(step('stop', PAUSE), step('tool-calls', ...startDrawing, PAUSE, endDrawing));
  await openBoard(page);
  await sendLine(page);
  await expect.poll(() => server.requests.length).toBe(1);
  await box(page).getByRole('button', { name: 'Stop' }).click();
  await expect(line(page)).toBeEditable();
  await expect(line(page)).toHaveValue(LINE);
  await expect.poll(() => server.stopped.length).toBe(1);

  await line(page).press('Enter');
  await expect.poll(() => elementCount(page)).toBe(3);
  await page.getByTestId('ask-stop').click();
  await expect(ask(page)).toHaveText('Ask');
  await expect.poll(() => server.stopped.length).toBe(2);
  await expect(quietReply(page)).toHaveCount(0);
  await expectChatClosed(page);
  expect(await elementCount(page)).toBe(3);
});

for (const [what, reply, words] of [
  ['asks something', step('tool-calls', askQuestion), 'Who is it for?'],
  ['finishes with nothing drawn', say('Hello there.'), 'Hello there.'],
] as const) {
  test(`opens the chat by itself when the assistant ${what}`, async ({ page, serve }) => {
    await serve([...reply]);
    await openBoard(page);
    await sendLine(page);
    await expect(chat(page)).not.toHaveAttribute('inert');
    await expect(chat(page)).toContainText(words);
    await expect(quietReply(page)).toHaveCount(0);
  });
}

test('carries on after a reload in the middle of a reply, and asks only once', async ({ page, serve }) => {
  const server = await serve(step('tool-calls', ...startDrawing, PAUSE, endDrawing), say('Done.'));
  await openBoard(page);
  await sendLine(page);
  await expect.poll(() => elementCount(page)).toBe(3);
  await page.reload();
  await expect.poll(() => elementCount(page)).toBe(3);
  await expect(box(page)).toHaveCount(0);
  server.release();
  await expect(chat(page)).toContainText('Done.');
  expect(server.requests).toHaveLength(2);
  expect(await elementCount(page)).toBe(3);
});

test('keeps a shared board empty, and waits for the first board of their own', async ({ page, serve }) => {
  await serve();
  await fakeLiveblocks(page);
  await openRoom(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 300], [420, 380]);
  await expect(box(page)).toHaveCount(0);
  await expect.poll(async () => (await savedBoards(page)).some(({ elements }) => elements.length > 0)).toBe(true);
  await switchBoard(page, 'My Board');
  await expect(box(page)).toBeVisible();
});

test('shows today’s line to someone signed in, and where the assistant is not set up', async ({ page }) => {
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: false } }));
  await openBoard(page);
  await expect(todaysButton(page)).toBeVisible();

  const user = { id: 'ada', name: 'Ada', email: 'ada@example.com' };
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: true } }));
  await page.route('**/api/auth/get-session', async (route) => {
    await expect(box(page).or(todaysButton(page))).toHaveCount(0);
    await route.fulfill({ json: { user } });
  });
  await page.reload();
  await expect(todaysButton(page)).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});
