import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';
import type { AskInput } from '@thinkix/ai';
import { USAGE_HEADER } from '@thinkix/ai/models';
import type { UIMessageChunk } from 'ai';
import { fulfillUIMessageStream } from './helpers/agent-stream';
import { fakeLiveblocks, openRoom } from './helpers/liveblocks';
import { coverWithKeyboard, drag, elementCount, getView, openBoard, pickTool, savedBoards } from './utils';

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

const draw = (...drawings: string[]): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  ...drawings.map((drawing, index): UIMessageChunk => (
    { type: 'tool-input-available', input: { drawing }, toolCallId: `draw-${index}`, toolName: 'draw' }
  )),
  { type: 'finish-step' },
  { type: 'finish', finishReason: 'tool-calls' },
];

const ask = (input: AskInput): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  { type: 'tool-input-available', input, toolCallId: 'ask', toolName: 'ask' },
  { type: 'finish-step' },
  { type: 'finish', finishReason: 'tool-calls' },
];

const run = (...commands: string[]): UIMessageChunk[] => [
  { type: 'start' },
  { type: 'start-step' },
  ...commands.map((command): UIMessageChunk => (
    { type: 'tool-input-available', input: { command }, toolCallId: crypto.randomUUID(), toolName: 'run' }
  )),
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

test('draws the diagram the assistant asks for, reports back what is on the board, and copies a shape of it', async ({ page }) => {
  const bodies: { messages: unknown[] }[] = [];
  await openPane(page, async (route, turn) => {
    bodies.push(route.request().postDataJSON());
    const [shapeId] = /shape:[\w-]+/.exec(JSON.stringify(bodies.at(-1))) ?? [];
    await fulfillUIMessageStream(route, [draw(DRAWING), run(`cp ${shapeId}`), say('Drawn.')][turn - 1]);
  });
  await send(page, 'Draw a flow');

  await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.');
  await expect.poll(() => elementCount(page)).toBe(6);
  await expect(page.getByRole('button', { name: 'Drew on the board Show on the board' })).toBeVisible();
  expect(JSON.stringify(bodies[0])).not.toMatch(/apiKey/i);
  expect(JSON.stringify(bodies[1].messages.slice(0, 1))).toBe(JSON.stringify(bodies[0].messages));
});

const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="1500"><rect width="1500" height="1500" fill="red"/></svg>`;

test('opens an image only when asked, once, smaller and on the board colour, and still has it after a reload', async ({ page }) => {
  interface Body { messages: { parts: { type: string; output?: { images?: string[] } }[] }[] }
  const bodies: Body[] = [];
  const answer = async (route: Route, turn: number) => {
    bodies.push(route.request().postDataJSON());
    const [{ elements: [{ id }] }] = await savedBoards(page);
    await fulfillUIMessageStream(route, [run(`cat ${id}`), run(`cat --image ${id}`), say('Half red.'), run(`cat --image ${id}`), say('Still red.')][turn - 1]);
  };
  const findImages = ({ messages }: Body) => messages.flatMap(({ parts }) => parts.flatMap(({ output }) => output?.images ?? []));
  await openPane(page, answer);
  const choosing = page.waitForEvent('filechooser');
  await pickTool(page, 'Image');
  await (await choosing).setFiles({ name: 'half.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(PICTURE) });
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(1);

  const host = page.locator('.board-host-svg');
  const board = await host.evaluate((element) => getComputedStyle(element).backgroundColor);
  // A tab in the background has not painted the board yet.
  await host.evaluate((element) => {
    window.requestAnimationFrame = () => 0;
    element.style.removeProperty('background-color');
  });
  await send(page, 'What is in the picture?');
  const messages = page.getByTestId('agent-message-list');
  await expect(messages).toContainText('Half red.');
  expect(bodies.slice(0, 2).flatMap(findImages)).toEqual([]);
  const [image] = findImages(bodies[2]);
  const seen = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const [red, green, blue, alpha] = context.getImageData(1900, 500, 1, 1).data;
    return { size: [bitmap.width, bitmap.height], corner: `rgb(${red}, ${green}, ${blue})`, alpha };
  }, image);
  expect(seen).toEqual({ size: [2000, 1000], corner: board, alpha: 255 });

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(messages).toContainText('Half red.');
  // Safari gives a PNG when it is asked for WebP.
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.toBlob = function (done, type, quality) {
      toBlob.call(this, done, type === 'image/webp' ? 'image/png' : type, quality);
    };
  });
  await send(page, 'And now?');
  await expect(messages).toContainText('Still red.');
  const [first, second] = findImages(bodies[4]);
  expect(first).toBe(image);
  expect(second).toMatch(/^\/9j\//);
  expect(JSON.stringify(bodies[4].messages.slice(0, 2))).toContain(JSON.stringify(bodies[2].messages[0]));
});

test('puts templates beside the work, one with new words, takes each step back with one undo, and fills a new board', async ({ page }) => {
  await openPane(page, async (route, turn) => {
    await fulfillUIMessageStream(route, [
      run('cp /templates/team/project-kickoff'),
      run('cp /templates/study/essay-plan essay-1="Should school start later, and who would gain?"'),
      say('Ready.'),
      run('mkdir Essay && cp /templates/study/essay-plan'),
      say('Made a board.'),
    ][turn - 1]);
  });
  // The new box stays selected, and a mind map must not go inside it.
  await pickTool(page, 'rectangle');
  await drag(page, [300, 200], [400, 280]);
  await send(page, 'Plan my essay');

  const messages = page.getByTestId('agent-message-list');
  await expect(messages).toContainText('Ready.');
  await expect(messages).toContainText('Added “Essay plan”');
  await expect.poll(() => elementCount(page)).toBe(26);
  const title = page.locator('.board-host-svg').getByText('Should school start later, and who would gain?');
  await expect(title).toBeInViewport({ ratio: 1 });
  const lines = await title.evaluate((words) => words.getClientRects().length);
  expect(lines).toBe(1);
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(26);

  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.click();
  await expect(title).toHaveCount(0);
  await expect.poll(() => elementCount(page)).toBe(2);
  await undo.click();
  await expect.poll(() => elementCount(page)).toBe(1);

  await send(page, 'On a new board');
  await expect(messages).toContainText('Made a board.');
  await expect.poll(() => elementCount(page)).toBe(24);
  const pane = (await page.getByTestId('agent-pane').boundingBox())!;
  await expect.poll(async () => {
    const drawing = (await page.locator('[data-board="true"] .element-host').boundingBox())!;
    return Math.abs(drawing.x + drawing.width / 2 - pane.x / 2);
  }).toBeLessThan(20);
});

test('centres a label that nearly fits on fewer lines, in a box that is no taller than its words', async ({ page }) => {
  const labels = `flow right
  a: Late decisions decisions and five them
  b: reports arrive late and owns | tools late because because five a nobody {hexagon}`;
  await openPane(page, (route, turn) => fulfillUIMessageStream(route, turn === 1 ? draw(labels) : say('Drawn.')));
  await send(page, 'Draw two boxes');
  await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.');

  const texts = await page.locator('.board-host-svg .plait-text-container').evaluateAll((containers) =>
    containers.map((container) => {
      const words = document.createRange();
      words.selectNodeContents(container);
      const lines = [...words.getClientRects()];
      const top = Math.min(...lines.map((line) => line.top));
      const bottom = Math.max(...lines.map((line) => line.bottom));
      const room = container.parentElement!.getBoundingClientRect();
      return { offset: Math.abs(top + bottom - room.top - room.bottom) / 2, spare: room.height - (bottom - top) };
    }),
  );
  expect(texts).toHaveLength(2);
  for (const { offset } of texts) expect(offset).toBeLessThan(2);
  expect(Math.min(...texts.map(({ spare }) => spare))).toBeLessThan(8);
});

test('frames several drawings made in one step, which are then presented in order', async ({ page }) => {
  await openPane(page, async (route, turn) => {
    const { messages } = route.request().postDataJSON();
    const texts = messages.at(-1).parts.map(({ output }: { output?: { text: string } }) => output?.text);
    const find = (label: string) => texts.join('\n').match(new RegExp(`\\w+:([\\w-]+)[^\\n]*"${label}`))?.[1];
    const frames = `frame "Problem" ${find('Start')} ${find('Done')} && frame "Success" ${find('Paid teams')}`;
    await fulfillUIMessageStream(route, [draw(DRAWING, 'mind Success\n  - Paid teams'), run(frames), say('Framed.')][turn - 1]);
  });
  await send(page, 'Make two slides');
  await expect(page.getByTestId('agent-message-list')).toContainText('Framed.');
  await expect(page.locator('.frame-name')).toHaveText(['1Problem', '2Success']);

  const [{ elements }] = await savedBoards(page);
  const [problem, success] = elements.filter(({ type }) => type === 'frame');
  expect(problem.points![1][0]).toBeLessThan(success.points![0][0]);
  const loose = elements.filter(({ type, frameId }) => !frameId && type !== 'frame' && type !== 'group');
  expect(loose).toEqual([]);

  await page.getByTestId('present-button').click();
  await expect(page.getByTestId('talk-bar')).toContainText('1 / 2Problem');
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

test('keeps the chat after a reload, and carries on an old one without drawing it again', async ({ page }) => {
  const bodies: { messages: { role: string }[] }[] = [];
  await openPane(page, async (route, turn) => {
    bodies.push(route.request().postDataJSON());
    await fulfillUIMessageStream(route, turn === 1 ? draw(DRAWING) : say(`Reply ${turn}.`));
  });
  const list = page.getByTestId('agent-message-list');
  await send(page, 'Draw a flow');
  await expect(list).toContainText('Reply 2.');

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(list).toContainText('Reply 2.');
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(list).toBeEmpty();
  await send(page, 'Something else');
  await expect(list).toContainText('Reply 3.');

  await page.getByRole('button', { name: 'Past chats' }).click();
  const chats = page.getByTestId('chat-history').getByRole('option');
  await expect(chats).toContainText(['Something else', 'Draw a flow']);
  await page.getByRole('button', { name: 'Delete Draw a flow' }).click();
  await expect(chats).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(chats).toContainText(['Something else', 'Draw a flow']);
  await chats.nth(1).click();
  await expect(list).toContainText('Reply 2.');

  const shape = page.locator('.element-host > g').filter({ hasText: 'Start' });
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 3000);
  await expect(shape).not.toBeInViewport();
  await page.getByRole('button', { name: 'Show on the board' }).click();
  await expect(shape).toBeInViewport();

  await send(page, 'Carry on');
  await expect(list).toContainText('Reply 4.');
  expect(bodies).toHaveLength(4);
  expect(bodies[3].messages.map(({ role }) => role)).toEqual(['user', 'assistant', 'user']);
  expect(await elementCount(page)).toBe(5);
});

test('says when it summarises a long chat, never shows the summary, and sends only what follows it', async ({ page }) => {
  await page.addInitScript(() => {
    const { fetch } = window;
    window.fetch = async (input, init) => {
      if (init?.method !== 'POST' || !String(input).includes('/api/agent')) return fetch(input, init);
      const stream = new ReadableStream({ start: (reply) => void Object.assign(window, { reply, sent: String(init.body) }) });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    };
  });
  const stream = (chunks: UIMessageChunk[]) =>
    page.evaluate((body) => {
      const { reply } = window as unknown as { reply: ReadableStreamDefaultController };
      reply.enqueue(new TextEncoder().encode(body));
      if (body.includes('"finish"')) reply.close();
    }, chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join(''));
  const readSent = () => page.evaluate(() => (window as unknown as { sent: string }).sent);

  await openPane(page, (route) => route.abort());
  const chat = page.getByTestId('agent-message-list');
  const running = chat.getByText('Summarising our chat so we can keep going');
  const divider = chat.getByText('Earlier messages summarised');

  await send(page, 'Plan the launch');
  await expect.poll(readSent).toContain('Plan the launch');
  await stream([
    { type: 'start' },
    { type: 'start-step' },
    { type: 'text-start', id: '0', providerMetadata: { anthropic: { type: 'compaction' } } },
  ]);
  await expect(running).toBeVisible();
  await expect(chat.getByText('Thinking')).toHaveCount(0);

  await stream([{ type: 'text-delta', id: '0', delta: 'Secret summary' }, { type: 'text-end', id: '0' }]);
  await expect(divider).toBeVisible();
  await expect(running).toHaveCount(0);
  await expect(chat.getByText('Thinking')).toBeVisible();

  await stream(say('The launch is planned.').slice(2));
  await expect(chat).toContainText('The launch is planned.');
  await expect(page.getByTestId('agent-send-button')).toBeVisible();

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(divider).toBeVisible();
  await expect(chat).toContainText('Plan the launch');
  await send(page, 'What next?');
  await expect.poll(readSent).toContain('What next?');
  expect(await readSent()).toContain('Secret summary');
  expect(await readSent()).not.toContain('Plan the launch');

  await page.getByRole('button', { name: 'Past chats' }).click();
  await expect(page.getByTestId('chat-history')).toContainText('Plan the launch');
  await expect(page.locator('body')).not.toContainText('Secret summary');
});

test('asks questions that outlive a reload, and carries on with the answers once', async ({ page }) => {
  const bodies: { messages: { parts: { type: string; output?: unknown }[] }[] }[] = [];
  const questions = [
    { question: 'Who is it for?', options: [{ label: 'Customers' }, { label: 'The team' }] },
    { question: 'Which parts?', options: [{ label: 'Now' }, { label: 'Next' }, { label: 'Later' }], multiple: true },
    { question: 'How far ahead?', options: [{ label: 'A month' }, { label: 'A year' }] },
  ];
  await openPane(page, async (route, turn) => {
    bodies.push(route.request().postDataJSON());
    await fulfillUIMessageStream(route, turn === 1 ? ask({ questions }) : say('On it.'));
  });
  await page.keyboard.type('Draw our roadmap');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Customers' })).toBeFocused();

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await page.getByRole('radio', { name: 'Customers' }).focus();
  for (const key of ['2', 'Enter', '1', '3']) await page.keyboard.press(key);
  await page.getByRole('group', { name: 'Which parts?' }).getByLabel('Your own answer').fill('Risks');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Skip' }).dblclick();

  const list = page.getByTestId('agent-message-list');
  await expect(list).toContainText('On it.');
  await expect(list).toContainText('Who is it for?The teamWhich parts?Now, Later, RisksHow far ahead?Skipped');
  await expect(page.getByTestId('agent-prompt-textarea')).toHaveValue('');
  expect(bodies).toHaveLength(2);
  expect(bodies[1].messages.at(-1)?.parts).toContainEqual(
    expect.objectContaining({ type: 'tool-ask', output: { answers: [['The team'], ['Now', 'Later', 'Risks'], []] } }),
  );
});

test('never fetches an outside image named in a reply or a thought, and still shows where a link goes', async ({ page }) => {
  const leaks: string[] = [];
  await page.route(/leak\.example/, (route) => {
    leaks.push(route.request().url());
    return route.abort();
  });
  const text = [
    '![Chart](https://leak.example/markdown.png)',
    '<img src="https://leak.example/html.png" alt="Html">',
    '<picture><source srcset="https://leak.example/source.png"><img src="//leak.example/picture.png" alt="Picture"></picture>',
    '$$\n\\includegraphics{https://leak.example/math.png}\n$$',
    '```mermaid\nflowchart LR\n  a@{ img: "https://leak.example/mermaid.png", label: "A", w: 60, h: 60 }\n```',
    '```mermaid\n%%{init: {"themeCSS": ".node rect{background-image:url(https://leak.example/theme.png)}"}}%%\nflowchart LR\n  a --> b\n```',
    '```mermaid\nflowchart LR\n  a["<img src=https://leak.example/label.png>"]\n```',
    '[Read more](https://leak.example/page?board=secret)',
    'The end.',
  ].join('\n\n');
  await openPane(page, (route) =>
    fulfillUIMessageStream(route, [
      { type: 'start' },
      { type: 'reasoning-start', id: 'thought' },
      { type: 'reasoning-delta', delta: text, id: 'thought' },
      { type: 'reasoning-end', id: 'thought' },
      ...say(text).slice(1),
    ]),
  );
  await send(page, 'Summarise my boards');
  const list = page.getByTestId('agent-message-list');
  await list.getByRole('button', { name: /^Thought/ }).click();
  await expect(list.getByText('The end.')).toHaveCount(2);
  await expect(list.getByText('mermaid.png')).toHaveCount(2);
  await expect(list.getByText('[Image: Chart]')).toHaveCount(2);

  for (const link of await list.getByText('Read more').all()) {
    await link.click();
    await expect(page.getByText('https://leak.example/page?board=secret')).toBeVisible();
    await page.keyboard.press('Escape');
  }
  expect(leaks).toEqual([]);
});

test('deletes a board only when the person clicks Delete, one board for each click', async ({ page }) => {
  const outputs: string[] = [];
  const turns = [
    run('mkdir Plan', 'mkdir Ideas'),
    say('Made them.'),
    run('pwd && rmdir Plan'),
    run('rmdir Plan', 'rmdir Ideas'),
    say('Finished.'),
  ];
  await openPane(page, async (route, turn) => {
    outputs.push(JSON.stringify(route.request().postDataJSON().messages.at(-1)));
    await fulfillUIMessageStream(route, turns[turn - 1]);
  });
  const boardNames = async () => (await savedBoards(page)).map(({ name }) => name);
  const card = page.getByTestId('delete-board-card');
  await send(page, 'Make two boards');
  await expect(page.getByTestId('agent-message-list')).toContainText('Made them.');

  await page.getByTestId('agent-prompt-textarea').fill('Delete them');
  await page.keyboard.press('Enter');
  await expect(card).toContainText('Delete the board “Plan”?');
  await expect(card).toContainText('permanently deleted');
  expect(outputs).toHaveLength(4);
  expect(outputs[3]).toContain('Nothing in this command was run');

  await expect(card.getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Escape');
  expect(await boardNames()).toEqual(expect.arrayContaining(['Plan', 'Ideas']));

  await card.getByRole('button', { name: 'Delete' }).click();
  await expect(card).toContainText('Delete the board “Ideas”?');
  await expect.poll(boardNames).not.toContain('Plan');
  expect(await boardNames()).toContain('Ideas');

  await card.getByRole('button', { name: 'Keep' }).click();
  await expect(page.getByTestId('agent-message-list')).toContainText('Finished.');
  expect(await boardNames()).toContain('Ideas');
  expect(outputs[4]).toContain('Removed /Plan/');
  expect(outputs[4]).toContain('The person chose to keep /Ideas/');
});

test('keeps the board when the person stops, reloads or starts another chat instead of answering', async ({ page }) => {
  let requests = 0;
  await openPane(page, async (route, turn) => {
    requests = turn;
    await fulfillUIMessageStream(route, turn === 1 ? run('mkdir Plan', 'rmdir Plan') : run('rmdir Plan', 'rmdir Plan'));
  });
  const card = page.getByTestId('delete-board-card');
  const list = page.getByTestId('agent-message-list');
  const expectKept = async (requestCount: number) => {
    await expect(card).toHaveCount(0);
    expect((await savedBoards(page)).map(({ name }) => name)).toContain('Plan');
    expect(requests).toBe(requestCount);
  };

  await send(page, 'Tidy up');
  await expect(card).toBeVisible();
  await page.getByTestId('agent-stop-button').click();
  await expect(page.getByTestId('agent-send-button')).toBeVisible();
  await expect(list).toContainText('Stopped');
  await expectKept(1);

  await send(page, 'Again');
  await expect(card).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('agent-toggle').click();
  await expect(card).toBeVisible();
  await page.reload();
  await expect(list).toContainText('Stopped');
  await expectKept(2);

  await send(page, 'Once more');
  await expect(card).toBeVisible();
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(list).toBeEmpty();
  await expectKept(3);
});

test('cannot name the other boards while this one is shared', async ({ page }) => {
  await fakeLiveblocks(page);
  let lastRequest = '';
  await openPane(page, async (route, turn) => {
    lastRequest = JSON.stringify(route.request().postDataJSON().messages.at(-1));
    await fulfillUIMessageStream(route, [run('mkdir Salaries'), say('Made it.'), run('ls /', 'cd Salaries'), say('Looked.')][turn - 1]);
  });
  await send(page, 'Make a board');
  await expect(page.getByTestId('agent-message-list')).toContainText('Made it.');

  await openRoom(page);
  await page.getByTestId('agent-toggle').click();
  await page.getByRole('button', { name: 'New chat' }).click();
  await send(page, 'What boards do I have?');
  await expect(page.getByTestId('agent-message-list')).toContainText('Looked.');
  expect(lastRequest).toContain('[current]');
  expect(lastRequest).toContain('This board is shared');
  expect(lastRequest).not.toContain('/Salaries/');
});

test('lists every page of a shared board’s comments', async ({ page }) => {
  await fakeLiveblocks(page).then(({ addThread, threads }) => {
    addThread('th_first', 'Ann', 'On the first page', { x: 0, y: 0 });
    addThread('th_second', 'Ann', 'On the second page', { x: 0, y: 0 });
    return page.route(/liveblocks\.io\/.*\/threads(\?|$)/, (route) => {
      const isSecond = new URL(route.request().url()).searchParams.has('cursor');
      const meta = { nextCursor: isSecond ? null : 'second', requestedAt: new Date().toISOString(), permissionHints: {} };
      return route.fulfill({
        json: { data: [threads[isSecond ? 1 : 0]], inboxNotifications: [], subscriptions: [], meta },
        headers: { 'access-control-allow-origin': '*' },
      });
    });
  });
  let lastRequest = '';
  await openPane(page, async (route, turn) => {
    lastRequest = JSON.stringify(route.request().postDataJSON().messages.at(-1));
    await fulfillUIMessageStream(route, turn === 1 ? run('ls comments') : say('Read them.'));
  });
  await openRoom(page);
  await page.getByTestId('agent-toggle').click();
  await send(page, 'What do people say?');
  await expect(page.getByTestId('agent-message-list')).toContainText('Read them.');
  expect(lastRequest).toContain('On the first page');
  expect(lastRequest).toContain('On the second page');
});

test('pauses a reply that never ends, counting again once the person answers or writes', async ({ page }) => {
  let requests = 0;
  const question = { question: 'Keep looking?', options: [{ label: 'Yes' }, { label: 'No' }] };
  await openPane(page, async (route, turn) => {
    requests = turn;
    if (turn === 3) return fulfillUIMessageStream(route, ask({ questions: [question] }));
    await fulfillUIMessageStream(route, turn === 24 ? say('All done.') : run('ls'));
  });
  await send(page, 'Look around');
  await page.getByRole('radio', { name: 'Yes' }).check();
  await page.getByRole('button', { name: 'Send answer' }).click();

  const notice = page.getByTestId('agent-pane').getByRole('alert');
  await expect(notice).toContainText('Ask it to carry on');
  expect(requests).toBe(23);

  await send(page, 'Carry on');
  await expect(page.getByTestId('agent-message-list')).toContainText('All done.');
  await expect(notice).toHaveCount(0);
  expect(requests).toBe(24);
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

const writePdf = (content: string) => `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length ${content.length}>>stream
${content}
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`;

const DROPPED = [
  { name: 'half.svg', type: 'image/svg+xml', content: Buffer.from(PICTURE) },
  { name: 'notes.md', type: '', content: Buffer.from('# Café') },
  { name: 'budget.docx', type: '', content: readFileSync('tests/e2e/fixtures/budget.docx') },
  { name: 'report.pdf', type: 'application/pdf', content: Buffer.from(writePdf('BT /F1 18 Tf 20 100 Td (Sales grew) Tj ET')) },
  { name: 'scan.pdf', type: 'application/pdf', content: Buffer.from(writePdf('')) },
];

test('sends dropped files as text and a smaller picture, gives them back when that fails, and keeps them after a reload', async ({ page }) => {
  interface FilePart { type: string; mediaType: string; filename: string; url: string }
  const sent: FilePart[][] = [];
  await openPane(page, async (route, turn) => {
    const { messages } = route.request().postDataJSON() as { messages: { parts: FilePart[] }[] };
    sent.push(messages.at(-1)!.parts.filter(({ type }) => type !== 'data-context'));
    if (turn === 1) return route.fulfill({ status: 429, body: 'Too fast' });
    await fulfillUIMessageStream(route, say('Read them.'));
  });
  const dropped = await page.evaluateHandle((files) => {
    const transfer = new DataTransfer();
    for (const { name, type, data } of files) {
      transfer.items.add(new File([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], name, { type }));
    }
    return transfer;
  }, DROPPED.map(({ content, ...file }) => ({ ...file, data: content.toString('base64') })));
  const pane = page.getByTestId('agent-pane');
  await pane.dispatchEvent('drop', { dataTransfer: dropped });
  const waiting = page.getByRole('list', { name: 'Attached files' }).getByRole('listitem');
  await expect(waiting).toHaveText(['half.svg', 'notes.md', 'budget.docx', 'report.pdf']);
  await expect(pane.getByRole('alert')).toContainText('This PDF is a scan');

  await send(page, 'Compare these');
  await expect(pane.getByRole('alert')).toContainText('Too fast');
  await expect(waiting).toHaveCount(4);
  await expect(page.getByTestId('agent-prompt-textarea')).toHaveValue('Compare these');
  const list = page.getByTestId('agent-message-list');
  await expect(list).toBeEmpty();

  await page.getByTestId('agent-prompt-textarea').fill('');
  await page.getByTestId('agent-send-button').click();
  await expect(list).toContainText('Read them.');
  await expect(waiting).toHaveCount(0);
  const [picture, ...texts] = sent[1];
  expect(picture).toMatchObject({ mediaType: 'image/webp', filename: 'half.svg' });
  expect(texts.map(({ mediaType, filename }) => [mediaType, filename])).toEqual(
    ['notes.md', 'budget.docx', 'report.pdf'].map((name) => ['text/plain', name]),
  );
  const [notes, budget, report] = texts.map(({ url }) => Buffer.from(url.split(',')[1], 'base64').toString());
  expect(notes).toBe('# Café');
  expect(budget).toMatch(/<h1>Budget<\/h1><table>.*<td><p>Venue<\/p><\/td><td><p>4200<\/p><\/td>/);
  expect(report).toBe('Page 1\nSales grew');

  await page.reload();
  await page.getByTestId('agent-toggle').click();
  await expect(list.getByTestId('attachment')).toHaveText(['half.svg', 'notes.md', 'budget.docx', 'report.pdf']);
  expect(await elementCount(page)).toBe(0);
});

test('says so when a reply is cut off after a drawing, instead of stopping without a word', async ({ page }) => {
  await openPane(page, (route) =>
    fulfillUIMessageStream(route, [...draw(DRAWING).slice(0, -1), { type: 'finish', finishReason: 'interrupted' }]),
  );
  await send(page, 'Draw a flow');
  await expect(page.getByTestId('agent-pane').getByRole('alert')).toContainText('cut off');
  await expect.poll(() => elementCount(page)).toBe(5);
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

const steps = ['Order', 'Pay', 'Check', 'Pack', 'Send', 'Track', 'Deliver', 'Review'];
const WIDE = `flow right\n${steps.map((step) => `  ${step}: ${step} the parcel`).join('\n')}\n  ${steps.join(' -> ')}: then`;
const TALL = WIDE.replace('right', 'down');

const expectAllInView = (page: Page) =>
  expect.poll(() => page.evaluate(() => {
    const board = document.querySelector('.plait-board-container')!.getBoundingClientRect();
    const shapes = [...document.querySelectorAll('[data-board] foreignObject')].map((shape) => shape.getBoundingClientRect());
    const isClear = ({ left, top, right, bottom }: DOMRect) =>
      left >= board.left && right <= board.right && top >= board.top + 64 && bottom <= board.bottom - 64;
    return shapes.length > 0 && shapes.every(isClear);
  })).toBe(true);

for (const [name, drawing] of [['wide', WIDE], ['tall', TALL]]) {
  test(`shows all of a ${name} drawing beside the chat once it is finished`, async ({ page }) => {
    await openPane(page, (route, turn) => fulfillUIMessageStream(route, turn === 1 ? draw(drawing) : say('Drawn.')));
    await send(page, 'Draw it');
    await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.', { timeout: 15_000 });
    await expectAllInView(page);
  });
}

test('leaves the view alone once someone zooms while it draws', async ({ page }) => {
  await openPane(page, (route, turn) => fulfillUIMessageStream(route, turn === 1 ? draw(WIDE) : say('Drawn.')));
  await send(page, 'Draw it');
  await expect.poll(() => elementCount(page)).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  const view = await getView(page);
  await expect(page.getByTestId('agent-message-list')).toContainText('Drawn.', { timeout: 15_000 });
  await expect(page.getByTestId('drawing-field')).toHaveCount(0);
  expect(await getView(page)).toEqual(view);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 } });

  test('draws above the sheet, which gives way after a message and stays clear of the keyboard', async ({ page }) => {
    await page.route('**/api/agent', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { isConfigured: true } })
        : fulfillUIMessageStream(route, draw(WIDE)),
    );
    await openBoard(page);
    await page.getByTestId('agent-toggle').tap();
    await page.getByRole('button', { name: 'Taller chat' }).tap({ position: { x: 150, y: 12 } });
    await page.getByTestId('agent-prompt-textarea').tap();
    await coverWithKeyboard(page, 260);
    const send = page.getByTestId('agent-send-button');
    await expect.poll(async () => (await send.boundingBox())!.y).toBeLessThan(380 - 28);

    await page.getByTestId('agent-prompt-textarea').fill('Draw a flow');
    await send.tap();
    await expect(page.getByTestId('agent-prompt-textarea')).not.toBeFocused();
    await coverWithKeyboard(page, 0);
    await expect(page.locator('[data-board] foreignObject').filter({ hasText: 'Review the parcel' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('drawing-field')).toHaveCount(0);
    await expectAllInView(page);
  });
});

test.describe('monthly allowance', () => {
  test.use({ timezoneId: 'Australia/Sydney' });

  test('shows what the server says, warns twice, stops when used up and starts again after the reset', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-13T18:00:00Z') });
    const usages = [{ plan: 'guest', usedShare: 0.8, messagesLeft: 7, resetsAt: Date.parse('2026-03-13T20:00:00Z') }];
    const readLast = () => usages.at(-1)!;
    await page.route('**/api/agent', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { isConfigured: true, usage: readLast() } });
      return fulfillUIMessageStream(route, say('Done.'), { [USAGE_HEADER]: JSON.stringify(readLast()) });
    });
    await openBoard(page);
    await page.keyboard.press(SHORTCUT);

    const usageButton = page.getByTestId('usage-button');
    const notice = page.getByTestId('usage-notice');
    const announced = page.getByTestId('agent-pane').getByRole('status');
    const sendWith = async (usedShare: number, messagesLeft: number) => {
      usages.push({ ...readLast(), usedShare, messagesLeft });
      await send(page, `Uses ${usedShare}`);
      if (usedShare < 1) await expect(usageButton).toHaveAccessibleName(`Usage, ${Math.round(usedShare * 100)}% used`);
      await expect(page.getByTestId('agent-send-button')).toBeVisible();
    };

    await usageButton.click();
    await expect(page.getByTestId('usage-meter')).toHaveText('80% used · about 7 messages left');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('usage-meter')).toBeHidden();
    await expect(page.getByTestId('agent-pane')).toBeVisible();
    await expect(notice).toBeHidden();

    await sendWith(0.86, 5);
    await expect(notice).toHaveText('You have used 86% of your usage limit. It resets on 14 March.');
    await expect(announced.filter({ hasText: '85%' })).toHaveCount(1);

    await sendWith(0.96, 1);
    await expect(announced.filter({ hasText: '95%' })).toHaveCount(1);

    await sendWith(1, 0);
    await expect(notice).toContainText('You’ve reached your usage limit');
    const prompt = page.getByTestId('agent-prompt-textarea');
    await expect(prompt).toHaveAttribute('placeholder', 'Ask again on 14 March');
    await prompt.fill('One more');
    await prompt.press('Enter');
    await expect(page.getByTestId('agent-send-button')).toBeDisabled();
    await expect(prompt).toHaveValue('One more');

    usages.push({ ...readLast(), usedShare: 0, messagesLeft: 25, resetsAt: Date.parse('2026-04-13T20:00:00Z') });
    await page.clock.fastForward('02:00:00');
    await expect(page.getByTestId('agent-send-button')).toBeEnabled();
    await expect(notice).toBeHidden();
  });
});

test.describe('speaking a message', () => {
  test.use({ locale: 'en-AU' });

  interface FakeRecognizer extends EventTarget {
    lang: string;
    isStopped: boolean;
  }

  const fakeRecognizer = (page: Page) =>
    page.addInitScript(() => {
      class Recognizer extends EventTarget {
        isStopped = false;
        start() {
          Object.assign(window, { recognizer: this });
        }
        stop() {}
        abort() {
          this.isStopped = true;
        }
      }
      Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: Recognizer });
    });

  const emit = (page: Page, type: string, detail: object = {}) =>
    page.evaluate(
      ([name, fields]) => {
        const { recognizer } = window as unknown as { recognizer: EventTarget };
        recognizer.dispatchEvent(Object.assign(new Event(name), fields));
      },
      [type, detail] as const,
    );

  const hear = (page: Page, transcript: string) =>
    emit(page, 'result', { resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });

  const readRecognizer = (page: Page) =>
    page.evaluate(() => {
      const { lang, isStopped } = (window as unknown as { recognizer: FakeRecognizer }).recognizer;
      return { lang, isStopped };
    });

  const speak = (page: Page) => page.getByRole('button', { name: 'Dictate' });
  const stopListening = (page: Page) => page.getByRole('button', { name: 'Stop listening' });

  test('adds what it hears after what is typed, leaves the caret alone, and never sends by itself', async ({ page }) => {
    await fakeRecognizer(page);
    let requests = 0;
    await openPane(page, async () => void requests++);
    const prompt = page.getByTestId('agent-prompt-textarea');
    await prompt.fill('Draw a');
    await speak(page).click();
    await hear(page, 'login flow');
    await expect(prompt).toHaveValue('Draw a login flow');
    expect((await readRecognizer(page)).lang).toBe('en-AU');

    await prompt.press('Home');
    await prompt.pressSequentially('Please ');
    await hear(page, ' with a reset');
    await prompt.pressSequentially('now ');
    await expect(prompt).toHaveValue('Please now Draw a login flow with a reset');

    await prompt.fill('描画');
    await hear(page, 'してください');
    await expect(prompt).toHaveValue('描画してください');

    await stopListening(page).click();
    await hear(page, '。');
    await emit(page, 'end');
    await expect(speak(page)).toBeVisible();
    await expect(prompt).toHaveValue('描画してください。');
    expect(requests).toBe(0);
  });

  test('stops listening when the message is sent or left, and drops words that arrive late', async ({ page }) => {
    await fakeRecognizer(page);
    await openPane(page, (route, turn) => (turn === 2 ? new Promise(() => {}) : fulfillUIMessageStream(route, say('Done.'))));
    const prompt = page.getByTestId('agent-prompt-textarea');
    const list = page.getByTestId('agent-message-list');
    const expectStoppedAfter = async (leave: () => Promise<unknown>) => {
      await speak(page).click();
      await expect(stopListening(page)).toBeVisible();
      await leave();
      await expect.poll(async () => (await readRecognizer(page)).isStopped).toBe(true);
      await hear(page, 'too late');
      await emit(page, 'end');
      await expect(prompt).toHaveValue('');
    };

    await expectStoppedAfter(() => send(page, 'First'));
    await expect(list).toContainText('Done.');
    await send(page, 'Second');
    await expectStoppedAfter(() => page.getByTestId('agent-stop-button').click());
    await expectStoppedAfter(() => page.getByRole('button', { name: 'New chat' }).click());
    await expectStoppedAfter(async () => {
      await page.getByRole('button', { name: 'Past chats' }).click();
      await page.getByTestId('chat-history').getByRole('option').first().click();
    });
    await expect(list).toContainText('First');
    await expectStoppedAfter(() => page.getByRole('button', { name: 'Close' }).click());
    await page.getByTestId('agent-toggle').click();
    await expectStoppedAfter(() => page.keyboard.press(SHORTCUT));
    await page.keyboard.press(SHORTCUT);
    await expect(speak(page)).toBeVisible();
  });

  test('says why it could not listen, stays calm over silence, and hides where speech is unsupported', async ({ page }) => {
    await fakeRecognizer(page);
    await openPane(page, (route) => route.abort());
    const alert = page.getByTestId('agent-pane').getByRole('alert');

    for (const [error, reason] of [
      ['not-allowed', 'cannot use the microphone'],
      ['audio-capture', 'No microphone'],
      ['network', 'Check your connection'],
    ]) {
      await speak(page).click();
      await expect(alert).toHaveCount(0);
      await emit(page, 'error', { error });
      await expect(alert).toContainText(reason);
      await expect(speak(page)).toBeVisible();
    }

    await speak(page).click();
    await emit(page, 'error', { error: 'no-speech' });
    await emit(page, 'end');
    await expect(page.getByText('Stopped after hearing nothing')).toBeVisible();
    await expect(alert).toHaveCount(0);

    await page.addInitScript(() => Object.assign(window, { webkitSpeechRecognition: undefined }));
    await page.reload();
    await page.getByTestId('agent-toggle').click();
    await expect(page.getByTestId('agent-send-button')).toBeVisible();
    await expect(speak(page)).toHaveCount(0);
  });
});
