import { expect, test, type Page } from '@playwright/test';
import { fakeLiveblocks, openRoom } from './helpers/liveblocks';
import { createSharedRoom } from './helpers/shared-room';
import { MOD, drag, drawFrames, elementCount, expectView, getView, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const AMBER = 2;
const stage = (page: Page) => page.getByRole('region', { name: '3D view' });
const bar = (page: Page) => page.getByTestId('board-3d-bar');
const selection = (page: Page) => page.locator('.board-active-svg .selection-rectangle');

async function open3D(page: Page) {
  await page.keyboard.press('3');
  await expect(bar(page)).toBeVisible();
}

async function leave3D(page: Page, key = '3') {
  await page.keyboard.press(key);
  await expect(stage(page)).toHaveCount(0);
}

test('3D loads when its menu item is touched, changes nothing, and gives back the view and the selection', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', async (response) => {
    if (!response.url().includes('.js')) return;
    const code = await response.text().catch(() => '');
    if (code.includes('WebGLRenderer')) scripts.push(response.url());
  });
  await openBoard(page);
  await drawFrames(page);
  await pickTool(page, 'rectangle');
  await drag(page, [340, 280], [440, 340]);
  await expect.poll(() => elementCount(page)).toBe(3);
  await page.keyboard.press(`${MOD}+c`);
  const view = await getView(page);
  const readSaved = async () => JSON.stringify((await savedBoards(page)).map(({ elements, viewport }) => ({ elements, viewport })));
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(3);
  const saved = await readSaved();
  await expect(selection(page)).toHaveCount(1);

  await openAppMenu(page);
  expect(scripts).toEqual([]);
  const item = page.getByRole('menuitem', { name: '3D view' });
  await item.hover();
  await expect.poll(() => scripts.length).toBeGreaterThan(0);
  await item.click();
  await expect(bar(page)).toBeVisible();
  await expect(page.getByTestId('board-toolbar')).toBeHidden();

  for (const key of ['Delete', 'Backspace', `${MOD}+v`, `${MOD}+d`, `${MOD}+x`, `${MOD}+z`, 'r', 'Shift+X', 'Enter', 'q']) {
    await page.keyboard.press(key);
  }
  await leave3D(page);

  await expect(page.getByTestId('board-toolbar')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectView(page, view);
  await expect(selection(page)).toHaveCount(1);
  expect(await elementCount(page)).toBe(3);
  await page.keyboard.press('Delete');
  await expect.poll(() => elementCount(page)).toBe(2);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(readSaved).toBe(saved);
});

test('coming back after looking around keeps the selected shape where it was on screen', async ({ page }) => {
  await openBoard(page);
  await drawFrames(page);
  await pickTool(page, 'rectangle');
  await drag(page, [340, 280], [440, 340]);
  await expect(selection(page)).toHaveCount(1);
  const before = await getView(page);

  await open3D(page);
  const frameName = stage(page).getByText('Frame 1');
  const start = await frameName.boundingBox();
  await page.keyboard.press('f');
  await expect.poll(() => frameName.boundingBox()).not.toEqual(start);
  await leave3D(page, 'Escape');
  await expect.poll(() => getView(page)).not.toEqual(before);
  await expect(selection(page)).toBeInViewport({ ratio: 1 });
});

test('changing your mind on the way in or out never leaves the board stuck', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 200], [900, 560]);
  await open3D(page);
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(600, 380);
  await expect(stage(page)).toHaveCount(0);

  await page.keyboard.press('3');
  await page.keyboard.press('3');
  await expect(stage(page)).toHaveCount(0);
  // The first picture is still being drawn, and must not open 3D when done.
  await page.waitForTimeout(500);
  await open3D(page);
});

test('a change from someone else shows up in 3D, and they lose my cursor', async ({ page: host, browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(host);
  await room.join(guest);
  await openRoom(host);
  await openRoom(guest);
  await drag(host, [600, 400], [620, 420]);
  await expect(guest.getByTestId('remote-cursor')).toHaveCount(1);

  await open3D(host);
  await expect(guest.getByTestId('remote-cursor')).toHaveCount(0);
  await host.mouse.move(500, 300);
  const read = async () => (await stage(host).screenshot()).toString('base64');
  const settle = async () => {
    const first = await read();
    return first === (await read());
  };
  await expect.poll(settle).toBe(true);
  const empty = await read();
  await pickTool(guest, 'rectangle');
  await drag(guest, [500, 300], [800, 500]);
  await expect.poll(read).not.toBe(empty);
  await expect(guest.getByTestId('remote-cursor')).toHaveCount(0);
});

test('a talk goes back to flat first, for the presenter and for someone who follows', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await openRoom(page);
  await drawFrames(page);
  const view = await getView(page);

  await open3D(page);
  await bar(page).getByRole('button', { name: 'Stack' }).click();
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByTestId('talk-bar')).toBeVisible();
  await expect(stage(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
  await expectView(page, view);

  await open3D(page);
  room.addPeer(AMBER, { name: 'Amber Falcon' });
  room.changePeer(AMBER, { presenting: { frameId: null, startedAt: Date.now() } });
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(stage(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop following' }).click();
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
});

test('a browser without WebGL stays flat and says so', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.assign(HTMLCanvasElement.prototype, {
      getContext(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : getContext.call(this, kind as never, ...(rest as []));
      },
    });
  });
  await openBoard(page);
  await page.keyboard.press('3');
  await expect(page.getByText('3D view needs WebGL')).toBeVisible();
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
});

test('losing WebGL goes back to a flat board that still works', async ({ page }) => {
  await openBoard(page);
  await open3D(page);
  await stage(page).locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByText('3D view stopped')).toBeVisible();
  await expect(stage(page)).toHaveCount(0);
  await pickTool(page, 'rectangle');
  await drag(page, [340, 280], [440, 340]);
  await expect.poll(() => elementCount(page)).toBe(1);
});
