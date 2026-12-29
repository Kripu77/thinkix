import { randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { chromium, type Browser, type Locator, type Page, type ViewportSize } from '@playwright/test';
import type { UIMessageChunk } from 'ai';
import { PAUSE, startReplyServer, type Script } from '../../tests/e2e/helpers/reply-server';
import { getView, savedBoards } from '../../tests/e2e/utils';
import { Recorder, showPointer } from './recorder';

const APP_URL = process.env.DEMO_URL ?? 'http://localhost:3000';
const GIF = '.github/assets/thinkix-demo.gif';
const MP4 = 'test-results/thinkix-demo.mp4';
const PROMPT = 'Design live order tracking for a food delivery app';
const CHUNK_MS = 40;
const DRAWING_SPEED = 1.6;
const FRAME_MARGIN = 6;
const SCREEN = { width: 1280, height: 720 };
const GUEST_SCREEN = { width: 1600, height: 1000 };

type Point = [number, number];

// A real reply to PROMPT, saved once so that every take matches.
const REPLY: UIMessageChunk[][] = JSON.parse(readFileSync(new URL('./reply.json', import.meta.url), 'utf8'));

const pace = (chunks: UIMessageChunk[]): Script =>
  chunks.flatMap((chunk): Script => (chunk.type === 'tool-input-delta' ? [chunk, PAUSE] : [chunk]));

class Person {
  private place: Point = [640, 400];

  constructor(readonly page: Page) {}

  async move([x, y]: Point, ms = 450): Promise<void> {
    const [fromX, fromY] = this.place;
    const start = performance.now();
    for (let part = 0; part < 1; ) {
      part = Math.min((performance.now() - start) / ms, 1);
      const eased = part * part * (3 - 2 * part);
      await this.page.mouse.move(fromX + (x - fromX) * eased, fromY + (y - fromY) * eased);
      await this.page.waitForTimeout(12);
    }
    this.place = [x, y];
  }

  async click(target: Locator, ms?: number): Promise<void> {
    await target.waitFor();
    const { x, y, width, height } = (await target.boundingBox())!;
    await this.move([x + width / 2, y + height / 2], ms);
    await this.page.mouse.down();
    await this.page.mouse.up();
  }

  async drag(from: Point, to: Point, ms: number): Promise<void> {
    await this.move(from, 250);
    await this.page.mouse.down();
    await this.move(to, ms);
    await this.page.mouse.up();
  }

  async fit(ms?: number): Promise<void> {
    await this.click(this.page.getByTitle('Zoom options'), ms);
    await this.click(this.page.getByRole('menuitem', { name: 'Fit to screen' }), 150);
  }
}

async function open(browser: Browser, name: string, room: string, viewport: ViewportSize): Promise<Person> {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  await context.addInitScript((own) => localStorage.setItem('thinkix:collaboration:name', own), name);
  const page = await context.newPage();
  await page.goto(`${APP_URL}/?room=${room}`);
  await page.getByTestId('collaboration-status-text').or(page.getByLabel(/Just you|online/)).first().waitFor();
  return new Person(page);
}

async function getAreas(page: Page): Promise<{ name: string; from: Point; to: Point }[]> {
  const boards = await savedBoards(page);
  const rects = boards.flatMap(({ elements }) => elements).flatMap(({ points = [] }) => {
    const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]));
    return points.length > 0 ? [{ left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }] : [];
  });
  const { zoom, x, y } = await getView(page);
  const onBoard = page.locator('[data-board="true"]');
  const [tripLeft, listLeft] = await Promise.all(
    ['Four days in Lisbon', 'Before we go'].map(async (text) => {
      const { x: left } = (await onBoard.getByText(text, { exact: true }).first().boundingBox())!;
      return (left - x) / zoom - 40;
    }),
  );
  const parts = [
    { name: 'Order tracking', left: -Infinity, right: tripLeft },
    { name: 'Four days in Lisbon', left: tripLeft, right: listLeft },
    { name: 'Before we go', left: listLeft, right: Infinity },
  ];
  return parts.map(({ name, left, right }) => {
    const held = rects.filter((rect) => rect.left >= left && rect.left < right);
    const edge = (pick: 'left' | 'top' | 'right' | 'bottom', choose: typeof Math.min) => choose(...held.map((rect) => rect[pick]));
    const toScreen = (boardX: number, boardY: number): Point => [boardX * zoom + x, boardY * zoom + y];
    return {
      name,
      from: toScreen(edge('left', Math.min) - FRAME_MARGIN, edge('top', Math.min) - FRAME_MARGIN),
      to: toScreen(Math.min(edge('right', Math.max), right - 3 * FRAME_MARGIN) + FRAME_MARGIN, edge('bottom', Math.max) + FRAME_MARGIN),
    };
  });
}

async function drawFrames(host: Person): Promise<void> {
  const { page } = host;
  for (const { name, from, to } of await getAreas(page)) {
    await page.keyboard.press('f');
    await host.drag(from, to, 100);
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Close frames' }).click();
  await host.move([900, 640], 50);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(400);
}

const browser = await chromium.launch({ executablePath: process.env.DEMO_BROWSER });
const room = `demo-${randomUUID()}`;
const [host, guest] = await Promise.all([open(browser, 'Sam', room, SCREEN), open(browser, 'Maya', room, GUEST_SCREEN)]);
host.page.setDefaultTimeout(8000);
guest.page.setDefaultTimeout(8000);
const { page } = host;
const replies = await startReplyServer(page.context(), (step) => pace(REPLY[step - 1]));
const pacing = setInterval(() => replies.release(), CHUNK_MS);
const recorder = new Recorder(page);
const onBoard = (text: string) => page.locator('[data-board="true"]').getByText(text, { exact: true }).first();

await page.reload();
await page.getByTestId('agent-toggle').click();
await showPointer(page);
const prompt = page.getByTestId('agent-prompt-textarea');
await prompt.click();
await host.move([1080, 560]);
await page.waitForTimeout(800);

recorder.start();
recorder.look({ zoom: 1.5, x: 0.8, y: 0.75 });
await prompt.pressSequentially(PROMPT, { delay: 18 });
await host.click(page.getByTestId('agent-send-button'), 250);
recorder.setSpeed(DRAWING_SPEED);
recorder.look({ zoom: 1.45, x: 0.35, y: 0.35 });
await onBoard('Recalculate').waitFor();
recorder.look({ zoom: 1.45, x: 0.35, y: 0.65 });
await onBoard('Loads on open').waitFor();
await page.waitForTimeout(500);
recorder.setSpeed(1);
recorder.look();
await host.click(page.getByRole('button', { name: /^Close/ }).last());
await page.waitForTimeout(300);

await recorder.skip(() => guest.fit());
const courier = guest.page.locator('[data-board="true"]').getByText('Courier app', { exact: true }).first();
await guest.move([1100, 600], 50);
const box = (await courier.boundingBox())!;
const start: Point = [box.x + box.width / 2, box.y + 8];
await guest.move([start[0] + 60, start[1] + 200], 500);
await guest.drag(start, [start[0] + 110, start[1]], 600);
await guest.page.keyboard.press('Escape');
await guest.page.keyboard.press('c');
await guest.move([start[0] + 150, start[1] + 12], 250);
await guest.page.mouse.down();
await guest.page.mouse.up();
await guest.page.getByRole('textbox', { name: 'Add a comment' }).fill('What if the courier goes offline?');
await guest.page.keyboard.press('Enter');
const pin = page.getByTestId('comment-pin');
await recorder.skip(() => pin.waitFor({ timeout: 20_000 }));
recorder.look({ zoom: 1.6, x: 0.7, y: 0.25 });
await host.click(pin);
await page.waitForTimeout(1300);
recorder.look();
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');

await host.click(page.getByTestId('app-menu-button'));
await host.click(page.getByRole('menuitem', { name: 'Templates' }), 250);
const gallery = page.getByRole('dialog', { name: /template/i });
await gallery.getByRole('option', { name: 'Trip plan', exact: true }).scrollIntoViewIfNeeded();
await host.click(gallery.getByRole('option', { name: 'Trip plan', exact: true }));
await page.waitForTimeout(500);
await host.click(gallery.getByRole('button', { name: 'Insert on board' }));
await page.waitForTimeout(900);
await page.keyboard.press('Escape');
await host.fit();
await page.waitForTimeout(500);

await recorder.skip(() => drawFrames(host));
await page.waitForTimeout(700);

await host.click(page.getByTestId('present-button'));
await page.keyboard.press('Home');
await host.move([470, 420], 900);
await page.waitForTimeout(300);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(800);
await page.keyboard.press('k');
for (const x of [640, 480, 640]) await host.move([x, 420], 220);
await page.waitForTimeout(400);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(1300);
await page.keyboard.press('Escape');
await page.waitForTimeout(1500);
await recorder.stop();

clearInterval(pacing);
replies.close();
await browser.close();
recorder.save(GIF, MP4);
console.log(`${GIF}: ${recorder.seconds.toFixed(1)}s, ${(statSync(GIF).size / 1e6).toFixed(1)} MB\n${MP4}`);
