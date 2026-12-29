import { expect, test, type Page, type Route } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { elementCount, openBoard } from './utils';

const SHORTCUT = process.platform === 'darwin' ? 'Meta+KeyJ' : 'Control+KeyJ';

const say = (text: string): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  { type: 'text-start', id: 'text' },
  { type: 'text-delta', delta: text, id: 'text' },
  { type: 'text-end', id: 'text' },
  { type: 'finish-step' },
  { type: 'finish', finishReason: 'stop' },
];

const DRAWING = `flow
  group app: App
    a: Start
    b: Done
  a -> b`;

const draw = (drawing: string): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  { type: 'tool-input-available', input: { drawing }, toolCallId: 'draw', toolName: 'draw' },
  { type: 'finish-step' },
  { type: 'finish', finishReason: 'tool-calls' },
];

async function openPane(page: Page, reply: (route: Route, turn: number) => Promise<void>, isConfigured = true) {
  let turn = 0;
  await page.route('**/api/agent', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { isConfigured } }) : reply(route, ++turn),
  );
  await openBoard(page);
  await page.keyboard.press(SHORTCUT);
  await expect(page.getByTestId('agent-prompt-textarea')).toBeVisible();
}

async function send(page: Page, prompt: string) {
  await page.getByTestId('agent-prompt-textarea').fill(prompt);
  await page.getByTestId('agent-send-button').click();
}

test('draws the diagram the assistant asks for, and reports back what is on the board', async ({ page }) => {
  const bodies: { messages: unknown[] }[] = [];
  await openPane(page, async (route, turn) => {
    bodies.push(route.request().postDataJSON());
    await fulfillUIMessageStream(route, turn === 1 ? draw(DRAWING) : say('Drawn.'));
  });
  await send(page, 'Draw a flow');

  await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.');
  await expect.poll(() => elementCount(page)).toBe(5);
  await expect(page.getByRole('button', { name: 'Drew on the board Show on the board' })).toBeVisible();
  expect(JSON.stringify(bodies[0])).not.toMatch(/apiKey/i);
  expect(JSON.stringify(bodies[1].messages.slice(0, 1))).toBe(JSON.stringify(bodies[0].messages));
});

test('draws while the reply is still arriving, keeps it when stopped, and undoes it in one go', async ({ page }) => {
  const chunks: UIMessageChunk[] = [
    { type: 'start' },
    { type: 'start-step' },
    { type: 'tool-input-start', toolCallId: 'draw', toolName: 'draw' },
    ...JSON.stringify({ drawing: `${DRAWING}\n  b -> ` }).slice(0, -2).match(/.{1,6}/g)!.map(
      (inputTextDelta): UIMessageChunk => ({ type: 'tool-input-delta', toolCallId: 'draw', inputTextDelta }),
    ),
  ];
  await page.addInitScript((body) => {
    const { fetch } = window;
    window.fetch = async (input, init) => {
      if (init?.method !== 'POST' || !String(input).includes('/api/agent')) return fetch(input, init);
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(body));
          init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
        },
      });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    };
  }, chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join(''));
  await openPane(page, (route) => route.abort());
  await send(page, 'Draw a flow');

  const drawn = page.locator('.element-host > g');
  await expect(drawn).toHaveText(['', 'App', 'Start', 'Done', '']);
  await expect(page.getByTestId('drawing-field')).toBeVisible();

  await page.getByTestId('agent-stop-button').click();
  await expect(page.getByText('Stopped')).toBeVisible();
  await expect(page.getByTestId('drawing-field')).toHaveCount(0);
  await expect(drawn).toHaveCount(5);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(drawn).toHaveCount(0);
});

test('asks about what is selected, with everything inside a selected group', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('thinkix-agent-settings', '{"apiKey":"old"}'));
  const contexts: { selection?: { count: number; text: string } }[] = [];
  await openPane(page, async (route, turn) => {
    const { messages } = route.request().postDataJSON();
    contexts.push(messages.at(-1).parts[0].data ?? {});
    await fulfillUIMessageStream(route, turn === 1 ? draw(DRAWING) : say('Hello.'));
  });
  await send(page, 'Draw a flow');
  await expect(page.getByTestId('agent-message-list')).toContainText('Hello.');
  await page.getByRole('button', { name: 'Close' }).click();

  const frame = (await page.locator('.element-host > g').first().boundingBox())!;
  await page.mouse.click(frame.x + frame.width - 1, frame.y + frame.height / 2);
  await page.getByTestId('ask-about-selection').click();
  await expect(page.getByTestId('agent-prompt-textarea')).toBeFocused();
  await page.keyboard.type('Make it green');
  await page.keyboard.press('Enter');

  await expect.poll(() => contexts.length).toBe(3);
  expect(contexts[2].selection?.count).toBe(5);
  expect(contexts[2].selection?.text).toContain('Start');
  await expect(page.getByTestId('agent-message-list')).toContainText('5 items from the board');
  expect(await page.evaluate(() => localStorage.getItem('thinkix-agent-settings'))).toBeNull();
});

test('says how to add the key, and shows what went wrong when a request fails', async ({ page }) => {
  await openPane(page, (route) => route.fulfill({ status: 503, body: 'No key on the server' }), false);
  await expect(page.getByTestId('agent-setup-notice')).toContainText('ANTHROPIC_API_KEY');
  await page.unrouteAll();

  await page.route('**/api/agent', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { isConfigured: true } })
      : route.fulfill({ status: 413, body: 'This conversation is too long. Start a new chat.' }),
  );
  await page.keyboard.press(SHORTCUT);
  await page.keyboard.press(SHORTCUT);
  await expect(page.getByTestId('agent-setup-notice')).toBeHidden();
  await send(page, 'Hi');
  await expect(page.getByTestId('agent-pane').getByRole('alert')).toContainText('too long');
});

test('stops a reply that is still on its way', async ({ page }) => {
  await openPane(page, () => new Promise(() => {}));
  await send(page, 'Take your time');
  await page.getByTestId('agent-stop-button').click();
  await expect(page.getByTestId('agent-send-button')).toBeVisible();
});

test('starts the controls and the canvas where they were when it opens', async ({ page }) => {
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: true } }));
  await openBoard(page);
  await expect(page.getByTestId('agent-pane')).toBeAttached();

  const [before, after] = await page.evaluate(async () => {
    const measure = () =>
      ['[data-testid="agent-toggle"]', '[data-testid="board-toolbar"]', '[data-board]'].map((selector) => {
        const { left, top } = document.querySelector(selector)!.getBoundingClientRect();
        return [Math.round(left), Math.round(top)];
      }).concat([[document.querySelector('[data-board]')!.clientWidth]]);

    const start = measure();
    document.querySelector<HTMLElement>('[data-testid="agent-toggle"]')!.click();
    await Promise.resolve();
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 0;
    }
    return [start, measure()];
  });

  expect(after).toEqual(before);
});
