import { expect, type Page } from '@playwright/test';
import { USAGE_HEADER } from '@thinkix/ai/models';
import type { UIMessageChunk } from 'ai';
import { fakeLiveblocks, openRoom } from './helpers/liveblocks';
import { PAUSE, say, step, test, type Script } from './helpers/reply-server';
import { drag, elementCount, openAppMenu, openBoard, pickTool, readTable, savedBoards, switchBoard } from './utils';

const LINE = 'How a new customer signs up';
const DRAWING = 'flow\n  a: Start\n  b: Done\n  a -> b\n';

const startDrawing: UIMessageChunk[] = [
  { type: 'tool-input-start', toolCallId: 'draw', toolName: 'draw' },
  { type: 'tool-input-delta', toolCallId: 'draw', inputTextDelta: JSON.stringify({ drawing: DRAWING }).slice(0, -2) },
];
const startSearch: UIMessageChunk = { type: 'tool-input-available', toolCallId: 'search', toolName: 'web_search', input: { query: 'sign up' } };
const endDrawing: UIMessageChunk = { type: 'tool-input-available', toolCallId: 'draw', toolName: 'draw', input: { drawing: DRAWING } };
const askQuestion: UIMessageChunk = {
  type: 'tool-input-available',
  toolCallId: 'ask',
  toolName: 'ask',
  input: { questions: [{ question: 'Who is it for?', options: [{ label: 'Customers' }, { label: 'The team' }] }] },
};

const inOrder = (...steps: Script[]) => (count: number) => steps[count - 1];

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
  const server = await serve(inOrder(step('tool-calls', PAUSE, ...startDrawing, PAUSE, endDrawing), say('Here are **two** steps.')));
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
  await page.setViewportSize({ width: 768, height: 1024 });
  const lastTool = await page.getByRole('button', { name: 'Canvas mode' }).boundingBox();
  const askBar = await page.getByTestId('top-right-bar').boundingBox();
  expect(askBar!.y).toBeGreaterThan(lastTool!.y + lastTool!.height);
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
  await quietReply(page).getByRole('button', { name: 'Ask for a change' }).click();
  await page.keyboard.type('add a budget step');
  await expect(chat(page).getByTestId('agent-prompt-textarea')).toHaveValue('Change this drawing: add a budget step');
  await expect(chat(page)).toContainText('from the board');
  await expect(chat(page).getByRole('list', { name: 'Suggestions' })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]).toContain('Deposit saved?');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => elementCount(page)).toBe(0);
});

test('blames the limit only when it is used up', async ({ page }) => {
  const usage = { plan: 'guest', usedShare: 0.1, messagesLeft: 20, resetsAt: Date.now() + 20 * 24 * 3600 * 1000 };
  const busy = { status: 409, headers: { [USAGE_HEADER]: JSON.stringify(usage) }, body: 'Another reply is still running.' };
  await page.route('**/api/agent', (route) =>
    route.fulfill(route.request().method() === 'GET' ? { json: { isConfigured: true } } : busy),
  );
  await openBoard(page);
  await sendLine(page);
  await expect(box(page).getByRole('alert')).toHaveText('Another reply is still running.');
});

test('leaves the keyboard to the board, hides for a tool and keeps the words', async ({ page, serve }) => {
  await serve(inOrder());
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
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => elementCount(page)).toBe(0);
  await expect(todaysButton(page)).toBeVisible();
  await page.reload();
  await expect(todaysButton(page)).toBeVisible();
});

test('copies, cuts and pastes in the box, not on the board', async ({ page, context, serve }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await serve(inOrder());
  await openBoard(page);
  await page.mouse.click(200, 600);
  await line(page).click();
  await page.keyboard.type('sign up');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+x');
  await expect(line(page)).toHaveValue('');
  await page.keyboard.press('ControlOrMeta+v');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(line(page)).toHaveValue('sign upsign up');
  expect(await elementCount(page)).toBe(0);
});

test('stops from the box before anything is drawn, and from Ask after', async ({ page, serve }) => {
  const server = await serve(inOrder(step('stop', PAUSE), step('tool-calls', ...startDrawing, PAUSE, endDrawing)));
  await openBoard(page);
  await sendLine(page);
  await expect.poll(() => server.requests.length).toBe(1);
  await box(page).getByRole('button', { name: 'Stop' }).click();
  await expect(line(page)).toBeEditable();
  await expect(line(page)).toHaveValue(LINE);
  await expect.poll(() => server.stopped.length).toBe(1);

  await page.evaluate(() => {
    const box = document.querySelector<HTMLFormElement>('[data-testid="first-visit"]')!;
    new MutationObserver((_, observer) => {
      const stop = box.querySelector<HTMLButtonElement>('[aria-label="Stop"]');
      if (!stop) return;
      observer.disconnect();
      stop.click();
    }).observe(box, { childList: true, subtree: true });
    box.requestSubmit();
  });
  await expect(line(page)).toBeEditable();

  await line(page).press('Enter');
  await expect.poll(() => elementCount(page)).toBe(3);
  await page.getByTestId('ask-stop').click();
  await expect(ask(page)).toHaveText('Ask');
  await expect.poll(() => server.stopped.length).toBe(2);
  await expect(quietReply(page)).toHaveCount(0);
  await expectChatClosed(page);
  expect(await elementCount(page)).toBe(3);
});

test('a question opens the chat but leaves the keyboard with someone naming a frame', async ({ page, serve }) => {
  const server = await serve(inOrder(step('tool-calls', ...startDrawing, endDrawing, PAUSE, askQuestion)));
  await openBoard(page);
  await sendLine(page);
  await expect.poll(() => elementCount(page)).toBe(3);
  await pickTool(page, 'Frame');
  await drag(page, [100, 480], [330, 620]);
  const name = page.getByRole('textbox', { name: 'Frame name' });
  await expect(name).toBeFocused();
  await page.keyboard.type('My ');
  server.release();
  await expect(chat(page)).toContainText('Who is it for?');
  await page.keyboard.type('frame');
  await expect(name).toHaveValue('My frame');

  await page.keyboard.press('ControlOrMeta+j');
  await expectChatClosed(page);
  await name.focus();
  await page.keyboard.press('ControlOrMeta+j');
  await expect(chat(page).getByTestId('agent-prompt-textarea')).toBeFocused();
});

test('gives the chat the keyboard again after someone opened it during a reply', async ({ page, serve }) => {
  const server = await serve(inOrder([PAUSE, ...say('Hello there.')]));
  await openBoard(page);
  await sendLine(page);
  await ask(page).click();
  const prompt = chat(page).getByTestId('agent-prompt-textarea');
  await expect(prompt).toBeFocused();
  server.release();
  await expect(chat(page)).toContainText('Hello there.');
  await expect.poll(() => readTable(page, 'chats')).toEqual([expect.not.objectContaining({ openReply: expect.anything() })]);
  await page.keyboard.press('ControlOrMeta+j');
  await expect(prompt).not.toBeFocused();
  await page.keyboard.press('ControlOrMeta+j');
  await expect(prompt).toBeFocused();
});

test('ends the work when someone visits another page meanwhile', async ({ page, serve }) => {
  const server = await serve(inOrder(step('tool-calls', ...startDrawing, PAUSE, endDrawing), say('Done.')));
  await openBoard(page);
  await sendLine(page);
  await expect(ask(page)).toHaveText('Drawing');
  await openAppMenu(page);
  await page.getByRole('menuitem', { name: 'About Thinkix' }).click();
  await expect(page).toHaveURL(/about/);
  server.release();
  await page.goBack();
  await expect(chat(page)).toContainText('Done.');
  await ask(page).click();
  await expectChatClosed(page);
  await expect(ask(page)).toHaveText('Ask');
});

for (const [when, rest] of [
  ['in the middle of a drawing and a search', [startSearch]],
  ['after a drawing, before a word', [endDrawing]],
] as const) {
  test(`says so when the reply is cut off ${when}`, async ({ page, serve }) => {
    const server = await serve(() => [...step('stop', ...startDrawing, PAUSE, ...rest).slice(0, -2), { type: 'finish', finishReason: 'interrupted' }]);
    await openBoard(page);
    await sendLine(page);
    await expect(ask(page)).toHaveText('Drawing');
    server.release();
    await expect(quietReply(page)).toContainText('cut off');
    await expect(ask(page)).toHaveText('Ask');
  });
}

test('draws an example on the second press when the first had no connection', async ({ page, context, serve }) => {
  await serve(inOrder());
  await openBoard(page);
  const example = box(page).getByRole('button', { name: 'Rent or buy' });
  const loaded = page.waitForLoadState('networkidle');
  await example.hover();
  await loaded;
  await context.setOffline(true);
  await example.click();
  await expect(page.getByText('The example did not draw')).toBeVisible();
  await context.setOffline(false);
  await example.click();
  await expect(quietReply(page)).toBeVisible();
});

test('lets go of the work when the chat is deleted in the middle of a drawing', async ({ page, serve }) => {
  const server = await serve(inOrder(step('tool-calls', ...startDrawing, PAUSE, endDrawing)));
  await openBoard(page);
  await sendLine(page);
  await expect(ask(page)).toHaveText('Drawing');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const deleting = opening.result.transaction('chats', 'readwrite');
          deleting.objectStore('chats').clear();
          deleting.oncomplete = () => resolve(opening.result.close());
        };
      }),
  );
  server.release();
  await expect(ask(page)).toHaveText('Ask');
});

test('sends another line after a question was left open', async ({ page, serve }) => {
  const server = await serve(inOrder(step('tool-calls', askQuestion), step('stop', PAUSE)));
  await openBoard(page);
  await sendLine(page);
  await expect(chat(page)).toContainText('Who is it for?');
  await ask(page).click();
  await sendLine(page);
  await expect.poll(() => server.requests.length).toBe(2);
  await expect(box(page).getByRole('status')).toHaveText('Thinking');
  await expectChatClosed(page);
});

for (const [what, reply, words] of [
  ['asks something', step('tool-calls', askQuestion), 'Who is it for?'],
  ['finishes with nothing drawn', say('Hello there.'), 'Hello there.'],
] as const) {
  test(`opens the chat by itself when the assistant ${what}`, async ({ page, serve }) => {
    await serve(() => [...reply]);
    await openBoard(page);
    await sendLine(page);
    await expect(chat(page)).not.toHaveAttribute('inert');
    await expect(chat(page)).toContainText(words);
    await expect(quietReply(page)).toHaveCount(0);
  });
}

test('carries on after a reload in the middle of a reply, and asks only once', async ({ page, serve }) => {
  const server = await serve(inOrder(step('tool-calls', ...startDrawing, PAUSE, endDrawing), say('Done.')));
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
  await serve(inOrder());
  await fakeLiveblocks(page);
  await openRoom(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 300], [420, 380]);
  await expect(box(page)).toHaveCount(0);
  await expect.poll(async () => (await savedBoards(page)).some(({ elements }) => elements.length > 0)).toBe(true);
  await switchBoard(page, 'My Board');
  await expect(box(page)).toBeVisible();
});

test('shows today’s line when the server never answers', async ({ page }) => {
  await page.route('**/api/agent', () => undefined);
  await openBoard(page);
  await expect(todaysButton(page)).toBeVisible({ timeout: 10_000 });
});

test('shows today’s line to someone signed in, and where the assistant is not set up', async ({ page }) => {
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: false } }));
  await openBoard(page);
  await expect(todaysButton(page)).toBeVisible();

  const user = { id: 'ada', name: 'Ada', email: 'ada@example.com' };
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: true } }));
  const { promise: answer, resolve: letAnswer } = Promise.withResolvers<void>();
  await page.route('**/api/auth/get-session', async (route) => {
    await answer;
    await route.fulfill({ json: { user } });
  });
  await page.reload();
  await expect(chat(page)).toBeAttached();
  await expect(box(page).or(todaysButton(page))).toHaveCount(0);
  letAnswer();
  await expect(todaysButton(page)).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});
