import { expect as baseExpect, test as base, type Page } from '@playwright/test';
import type { UIMessage, UIMessageChunk } from 'ai';
import { PAUSE, startReplyServer, type Script } from './helpers/reply-server';
import { createSharedRoom } from './helpers/shared-room';
import { elementCount, openBoard, savedBoards } from './utils';

const SHORTCUT = process.platform === 'darwin' ? 'Meta+KeyJ' : 'Control+KeyJ';

// A reload and a drawing together outlast the usual five seconds on a busy machine.
const expect = baseExpect.configure({ timeout: 15_000 });

type ReplyServer = Awaited<ReturnType<typeof startReplyServer>>;
type WriteStep = Parameters<typeof startReplyServer>[1];

const step = (finishReason: 'stop' | 'tool-calls', ...chunks: Script): Script => [
  { type: 'start' },
  { type: 'start-step' },
  ...chunks,
  { type: 'finish-step' },
  { type: 'finish', finishReason },
];
const say = (delta: string) =>
  step('stop', { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta }, { type: 'text-end', id: 't' });
const run = (command: string): UIMessageChunk => ({
  type: 'tool-input-available', toolCallId: `call-${command.split(' ')[0]}`, toolName: 'run', input: { command },
});

const LINES = ['flow\n', '  group app: App\n', '    a: Start\n', '    b: Done\n', '  a -> b\n', '  b -> c: Then\n'];
const DRAWN = 7;
const start: UIMessageChunk[] = [
  { type: 'tool-input-start', toolCallId: 'draw', toolName: 'draw' },
  { type: 'tool-input-delta', toolCallId: 'draw', inputTextDelta: '{"drawing":"' },
];
const lines = (from: number, to?: number) =>
  LINES.slice(from, to).map((line): UIMessageChunk => (
    { type: 'tool-input-delta', toolCallId: 'draw', inputTextDelta: JSON.stringify(line).slice(1, -1) }
  ));
const end: UIMessageChunk = {
  type: 'tool-input-available', toolCallId: 'draw', toolName: 'draw', input: { drawing: LINES.join('') },
};
const findShape = (messages: UIMessage[]) => /shape:[\w-]+/.exec(JSON.stringify(messages))![0];

const test = base.extend<{ serve: (writeStep: WriteStep) => Promise<ReplyServer> }>({
  serve: async ({ context }, provide) => {
    const servers: ReplyServer[] = [];
    await provide(async (writeStep) => {
      const server = await startReplyServer(context, writeStep);
      servers.push(server);
      return server;
    });
    servers.forEach((server) => server.close());
  },
});

const chat = (page: Page) => page.getByTestId('agent-message-list');

async function ask(page: Page) {
  await openBoard(page);
  await send(page);
}

async function send(page: Page) {
  await page.keyboard.press(SHORTCUT);
  await page.getByTestId('agent-prompt-textarea').fill('Draw a flow');
  await page.getByTestId('agent-send-button').click();
}

/** Draws, copies a shape of it, and waits right after the copy. */
const copyThenWait: WriteStep = (count, messages) =>
  [
    () => step('tool-calls', ...start, ...lines(0), end),
    () => step('tool-calls', run(`cp ${findShape(messages)}`), PAUSE),
    () => say('Copied.'),
  ][count - 1]();

for (const cut of [1, 3, 5]) {
  test(`finishes a drawing that a reload cut after line ${cut}, without a second copy of anything`, async ({ page, serve }) => {
    const server = await serve((count) =>
      count === 1 ? step('tool-calls', ...start, ...lines(0, cut), PAUSE, ...lines(cut), end) : say('Drawn.'),
    );
    await ask(page);
    await expect.poll(() => server.requests.length).toBe(1);
    if (cut > 1) await expect.poll(() => elementCount(page)).toBeGreaterThan(0);
    await page.reload();
    server.release();

    await expect(chat(page)).toContainText('Drawn.');
    expect(await elementCount(page)).toBe(DRAWN);
    const [board] = await savedBoards(page);
    expect(new Set(board.elements.map((element) => JSON.stringify(element.points))).size).toBe(DRAWN);
    expect(server.requests).toHaveLength(2);
  });
}

test('finishes a drawing cut by a reload on a shared board, once for everyone', async ({ page, browser, serve }) => {
  const server = await serve((count) =>
    count === 1 ? step('tool-calls', ...start, ...lines(0, 5), PAUSE, ...lines(5), end) : say('Drawn.'),
  );
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(page);
  await room.join(guest);
  await openBoard(page);
  await page.getByTestId('collaborate-button').click();
  await expect(page.getByTestId('collaboration-status-text')).toBeVisible();
  await guest.goto(page.url());
  await send(page);
  await expect.poll(() => elementCount(guest)).toBeGreaterThan(2);
  await page.reload();
  server.release();

  await expect(chat(page)).toContainText('Drawn.');
  expect(await elementCount(page)).toBe(DRAWN);
  await expect.poll(() => elementCount(guest)).toBe(DRAWN);
  expect(server.requests).toHaveLength(2);
});

test('reuses the result of a command when the reply is read again after it', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect(chat(page)).toContainText('Duplicated 1 shape');
  await page.reload();
  await expect(page.getByTestId('agent-stop-button')).toBeVisible();
  server.release();

  await expect(chat(page)).toContainText('Copied.');
  expect(await elementCount(page)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(3);
  const last = server.requests[2].messages.at(-1)!;
  expect(last.parts.filter(({ type }) => type.startsWith('tool-'))).toMatchObject([
    { state: 'output-available' },
    { state: 'output-available' },
  ]);
});

test('does not delete again, and says it cannot tell, when the reload came before the result', async ({ page, serve }) => {
  const server = await serve((count) =>
    [() => step('tool-calls', run('mkdir Plan')), () => step('tool-calls', run('rmdir Plan')), () => say('Checked.')][count - 1](),
  );
  await ask(page);
  await expect(page.getByTestId('delete-board-card')).toBeVisible();
  await page.reload();

  await expect(chat(page)).toContainText('Checked.');
  await expect(page.getByTestId('delete-board-card')).toHaveCount(0);
  expect((await savedBoards(page)).map(({ name }) => name)).toContain('Plan');
  expect(JSON.stringify(server.requests[2].messages.at(-1))).toContain('may or may not have happened');
});

async function openSecondTab(page: Page) {
  const second = await page.context().newPage();
  await openBoard(second);
  await second.keyboard.press(SHORTCUT);
  await second.getByRole('button', { name: 'Past chats' }).click();
  await second.getByTestId('chat-history').getByRole('option').click();
  return second;
}

async function openWaitingTab(page: Page) {
  const second = await openSecondTab(page);
  await expect(second.getByTestId('agent-stop-button')).toBeVisible();
  return second;
}

test('only one of two tabs acts, and the other shows the answer when it is done', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect.poll(() => elementCount(page)).toBe(DRAWN + 1);
  const second = await openWaitingTab(page);
  server.release();

  await expect(chat(page)).toContainText('Copied.');
  await expect(chat(second)).toContainText('Copied.');
  await expect(second.getByTestId('agent-send-button')).toBeVisible();
  expect(await elementCount(page)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(3);
});

test('a second tab takes the reply over when the first one closes', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect.poll(() => elementCount(page)).toBe(DRAWN + 1);
  const second = await openWaitingTab(page);
  await page.close();
  server.release();

  await expect(chat(second)).toContainText('Copied.');
  expect(await elementCount(second)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(3);
});

test('stop in a second tab ends the reply on the server and sends no further step', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect.poll(() => elementCount(page)).toBe(DRAWN + 1);
  const second = await openWaitingTab(page);
  await second.getByTestId('agent-stop-button').click();
  await expect.poll(() => server.stopped).toEqual([server.requests[1].replyId]);
  server.release();

  await expect(page.getByTestId('agent-send-button')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeVisible();
  await expect(page.getByTestId('agent-stop-button')).toHaveCount(0);
  expect(server.requests).toHaveLength(2);
});

test('carries on by itself after the connection drops, keeping the earlier steps', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect.poll(() => elementCount(page)).toBe(DRAWN + 1);
  server.dropConnections();
  server.release();

  await expect(chat(page)).toContainText('Copied.');
  await expect(page.getByTestId('agent-pane').getByRole('alert')).toHaveCount(0);
  expect(await elementCount(page)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(3);
  expect(server.requests[2].messages.at(-1)!.parts.filter(({ type }) => type === 'step-start')).toHaveLength(2);
});

test('sends a step again when the connection dropped before the server got it', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  let sent = 0;
  await page.route('**/api/agent', (route) => (route.request().method() === 'POST' && ++sent === 2 ? route.abort() : route.fallback()));
  await ask(page);
  await expect.poll(() => elementCount(page)).toBe(DRAWN + 1);
  server.release();

  await expect(chat(page)).toContainText('Copied.');
  await expect(page.getByTestId('agent-pane').getByRole('alert')).toHaveCount(0);
  expect(await elementCount(page)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(3);
});

test('keeps what was there and says so when the server no longer has the reply', async ({ page, serve }) => {
  const server = await serve(copyThenWait);
  await ask(page);
  await expect(chat(page)).toContainText('Duplicated 1 shape');
  server.forgetReplies();
  await page.reload();

  await expect(page.getByTestId('agent-pane').getByRole('alert')).toContainText('cut off');
  await expect(page.getByTestId('agent-send-button')).toBeVisible();
  expect(await elementCount(page)).toBe(DRAWN + 1);
  expect(server.requests).toHaveLength(2);
});

test('keeps what someone typed in a tab whose chat is being answered in another', async ({ page, serve }) => {
  const server = await serve((count) => (count === 1 ? say('Hello.') : step('stop', PAUSE)));
  await ask(page);
  await expect(chat(page)).toContainText('Hello.');
  const second = await openSecondTab(page);
  await expect(chat(second)).toContainText('Hello.');
  await page.getByTestId('agent-prompt-textarea').fill('First');
  await page.getByTestId('agent-send-button').click();
  await expect.poll(() => server.requests.length).toBe(2);

  await second.getByTestId('agent-prompt-textarea').fill('Second');
  await second.getByTestId('agent-send-button').click();
  await expect(second.getByTestId('agent-pane').getByRole('alert')).toContainText('another tab');
  await expect(second.getByTestId('agent-prompt-textarea')).toHaveValue('Second');
  expect(server.requests).toHaveLength(2);
});
