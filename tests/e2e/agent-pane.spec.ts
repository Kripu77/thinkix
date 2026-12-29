import { expect, test, type Page, type Route } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { elementCount, openBoard } from './utils';

const SHORTCUT = process.platform === 'darwin' ? 'Meta+KeyJ' : 'Control+KeyJ';

const say = (text: string): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'text-start', id: 'text' },
  { type: 'text-delta', delta: text, id: 'text' },
  { type: 'text-end', id: 'text' },
  { type: 'finish', finishReason: 'stop' },
];

const run = (command: string): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'tool-input-available', input: { command }, toolCallId: command, toolName: 'run' },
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
  const bodies: { model: string; messages: unknown[] }[] = [];
  await openPane(page, async (route, turn) => {
    bodies.push(route.request().postDataJSON());
    await fulfillUIMessageStream(route, turn === 1 ? run('write mermaid "graph TD\\nA[Start]-->B[Done]"') : say('Drawn.'));
  });
  await send(page, 'Draw a flow');

  await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.');
  await expect.poll(() => elementCount(page)).toBe(3);
  await expect(page.getByTestId('agent-tool-row')).toHaveCount(1);
  expect(bodies[0].model).toBe('claude-haiku-5-5');
  expect(JSON.stringify(bodies[0])).not.toMatch(/apiKey/i);
  expect(JSON.stringify(bodies[1].messages.slice(0, 1))).toBe(JSON.stringify(bodies[0].messages));
});

test('remembers the chosen model and forgets keys that older versions kept in the browser', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('thinkix-agent-settings', '{"apiKey":"old"}'));
  let model = '';
  await openPane(page, async (route) => {
    model = route.request().postDataJSON().model;
    await fulfillUIMessageStream(route, say('Hello.'));
  });
  await page.getByTestId('agent-model-select').click();
  await page.getByRole('option', { name: 'Opus 5.6' }).click();
  await send(page, 'Hi');

  await expect(page.getByTestId('agent-message-list')).toContainText('Hello.');
  expect(model).toBe('claude-opus-5-6');
  expect(await page.evaluate(() => localStorage.getItem('thinkix-agent-model'))).toBe('claude-opus-5-6');
  expect(await page.evaluate(() => localStorage.length && localStorage.getItem('thinkix-agent-settings'))).toBeNull();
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
