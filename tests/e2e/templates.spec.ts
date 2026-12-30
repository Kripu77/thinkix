import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import templates from '../../features/templates/templates.json' with { type: 'json' };
import { openPro } from './helpers/open-pro';
import { createSharedRoom } from './helpers/shared-room';
import { drag, elementCount, MOD, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const BOARDS = 'features/templates/boards';

const startButton = (page: Page) => page.getByRole('button', { name: 'Start from a template' });
const gallery = (page: Page) => page.getByRole('dialog', { name: /template/i });
const option = (page: Page, name: string) => gallery(page).getByRole('option', { name, exact: true });
const preview = (page: Page) => gallery(page).locator('.board-host-svg');

async function openFromMenu(page: Page) {
  await openAppMenu(page);
  await page.getByRole('menuitem', { name: 'Templates' }).click();
  await expect(preview(page)).toBeVisible();
}

async function expectWholeBoardInView(page: Page) {
  const { zoom } = (await savedBoards(page)).find(({ name }) => name !== 'My Board')!.viewport;
  expect(zoom).toBeLessThanOrEqual(1);
  const drawing = (await page.locator('[data-board="true"] .element-host').boundingBox())!;
  const toolbar = (await page.getByRole('button', { name: 'Select', exact: true }).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  const barHeight = toolbar.y + toolbar.height;
  expect(drawing.x).toBeGreaterThan(0);
  expect(drawing.x + drawing.width).toBeLessThan(width);
  expect(drawing.y).toBeGreaterThan(barHeight);
  expect(drawing.y + drawing.height).toBeLessThan(height - barHeight);
}

function watchBoardRequests(page: Page) {
  const files: string[] = [];
  page.on('request', (request) => {
    const file = new URL(request.url()).pathname.match(/^\/templates\/(.+)$/)?.[1];
    if (file) files.push(file);
  });
  return files;
}

function readBoardTexts(): string[] {
  const texts: string[] = [];
  for (const file of readdirSync(BOARDS)) {
    JSON.parse(readFileSync(`${BOARDS}/${file}`, 'utf8'), (key, value) => {
      if (key === 'text' && typeof value === 'string' && value.length > 24) texts.push(value);
      return value;
    });
  }
  return texts;
}

test('loads nothing of the templates before the gallery opens, then only the board that is chosen', async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.text());
  });
  const requested = watchBoardRequests(page);
  await openBoard(page);
  await page.waitForLoadState('networkidle');

  const firstLoad = (await Promise.all(scripts)).join('\n');
  const names = templates.flatMap(({ name, about }) => [name, about]);
  const texts = [...names, ...readBoardTexts()];
  expect(texts.length).toBeGreaterThan(300);
  expect(firstLoad).toContain('Start from a template');
  expect(texts.filter((text) => firstLoad.includes(text))).toEqual([]);
  expect(requested).toEqual([]);

  await startButton(page).click();
  await expect(preview(page)).toContainText('Saturday market');
  expect(requested).toEqual(['brainstorm']);
  await option(page, 'Team retro').click();
  await expect(preview(page)).toContainText('How did this month go?');
  expect(requested).toEqual(['brainstorm', 'team-retro']);
  await gallery(page).getByRole('radio', { name: 'Full' }).click();
  await expect(gallery(page).getByRole('status')).toContainText('75 minutes');
  await expect(preview(page)).toContainText('April retro');
  expect(requested).toEqual(['brainstorm', 'team-retro', 'team-retro-full']);
});

test('zooms and drags around a template, while the search keeps the keys', async ({ page }) => {
  await openBoard(page);
  await startButton(page).click();
  const title = preview(page).getByText('How do we get more people', { exact: false }).first();
  await expect(title).toBeVisible();
  const zoomIn = gallery(page).getByRole('button', { name: 'Zoom in' });
  const fitted = (await title.boundingBox())!;

  await zoomIn.click();
  await expect.poll(async () => (await title.boundingBox())!.width).toBeGreaterThan(fitted.width * 1.05);
  const zoomed = (await title.boundingBox())!;
  const frame = (await gallery(page).locator('.viewport-container').boundingBox())!;
  const middle: [number, number] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  await drag(page, middle, [middle[0] - 90, middle[1] + 40]);
  await expect.poll(async () => (await title.boundingBox())!.x).toBeLessThan(zoomed.x - 40);

  await page.keyboard.press('ArrowDown');
  await expect(option(page, 'What to do first')).toHaveAttribute('aria-selected', 'true');
  await expect(gallery(page).getByRole('button', { name: 'Insert on board' })).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(gallery(page)).toHaveCount(0);
  await expect.poll(() => elementCount(page)).toBeGreaterThan(0);
});

test('adds a template beside the work with one undo, and makes a new board without touching the old one', async ({ page }) => {
  await openBoard(page);
  const place = await startButton(page).boundingBox();
  await startButton(page).hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await page.mouse.wheel(140, 90);
  await expect.poll(async () => (await savedBoards(page))[0].viewport.zoom).toBeGreaterThan(1);
  expect(await startButton(page).boundingBox()).toEqual(place);
  await pickTool(page, 'rectangle');
  await expect(startButton(page)).toHaveCount(0);
  await drag(page, [300, 200], [400, 280]);
  await expect.poll(() => elementCount(page)).toBe(1);

  for (const count of [15, 29]) {
    await openFromMenu(page);
    await expect(gallery(page).getByRole('combobox')).toBeFocused();
    await page.keyboard.type('architecture');
    await expect(preview(page)).toContainText('Database');
    for (let held = 0; held < 20; held++) await page.keyboard.down('Enter');
    await expect(gallery(page)).toHaveCount(0);
    for (let held = 0; held < 5; held++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect.poll(() => elementCount(page)).toBe(count);
  }
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(29);
  const [{ elements }] = await savedBoards(page);
  const ids = new Set(elements.map(({ id }) => id));
  expect(ids.size).toBe(29);
  const ends = elements.flatMap(({ source, target }) => [source?.boundId, target?.boundId]).filter(Boolean);
  expect(ends).toHaveLength(16);
  expect(ends.filter((id) => !ids.has(id!))).toEqual([]);
  const left = (element: (typeof elements)[number]) => Math.min(...element.points!.map(([x]) => x));
  const [, workEnd] = elements[0].points!;
  expect(Math.min(...elements.slice(1).map(left))).toBeGreaterThan(workEnd[0]);

  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(page)).toBe(15);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(page)).toBe(1);

  await page.getByRole('button', { name: 'My Board' }).click();
  await page.getByRole('button', { name: 'New from template' }).click();
  await option(page, 'Team retro').click();
  await gallery(page).getByRole('button', { name: 'Create board' }).click();
  await expect(page.getByRole('button', { name: 'Team retro' })).toBeVisible();
  await expect.poll(() => elementCount(page)).toBe(46);
  await expectWholeBoardInView(page);
  await page.mouse.click(100, 400);
  await page.keyboard.press(`${MOD}+a`);
  const mainBar = (await page.getByTestId('board-toolbar').boundingBox())!;
  const barTop = async () => (await page.getByTestId('selection-toolbar').boundingBox())?.y;
  await expect.poll(barTop).toBeGreaterThan(mainBar.y + mainBar.height);
  const boards = await savedBoards(page);
  expect(boards.map((board) => [board.name, board.elements.length]).sort()).toEqual([['My Board', 1], ['Team retro', 46]]);
});

test('adds the Full team retro twice, with frames that hold their own parts, present in order and undo together', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openBoard(page);
  const readElements = async () => (await savedBoards(page))[0].elements;
  for (const count of [113, 226]) {
    await openFromMenu(page);
    await option(page, 'Team retro').click();
    await gallery(page).getByRole('radio', { name: 'Full' }).click();
    await gallery(page).getByRole('button', { name: 'Insert on board' }).click();
    await expect.poll(async () => (await readElements()).length).toBe(count);
  }

  const parts = ['Check in', 'Did we keep our promises?', 'What happened, in order', 'What we think about it', 'Dig into one', 'Promise two things'];
  const names = [...parts, ...parts.map((name) => `${name} copy`)];
  const bar = page.getByTestId('talk-bar');
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(bar).toBeVisible();
  await page.keyboard.press('Home');
  for (const [index, name] of names.entries()) {
    await expect(bar).toContainText(`${index + 1} / 12${name}`);
    await page.keyboard.press('ArrowRight');
  }
  await expect(bar).toContainText('Whole board');
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();

  await page.mouse.click(1240, 400);
  await expect(page.locator('.frame-name [data-selected]')).toHaveCount(0);

  const before = await readElements();
  const label = (await page.locator('.frame-name').filter({ hasText: 'Check in copy' }).locator('span').last().boundingBox())!;
  const grip: [number, number] = [label.x + label.width / 2, label.y + label.height / 2];
  await drag(page, grip, [grip[0] + 60, grip[1] - 90]);
  const readMoved = async () => {
    const after = await readElements();
    return before.flatMap(({ id, points }, index) => {
      const [[x, y], [newX, newY]] = [points![0], after[index].points![0]];
      return x === newX && y === newY ? [] : [{ id, by: [Math.round(newX - x), Math.round(newY - y)] }];
    });
  };
  const { id: frameId } = before.filter(({ type }) => type === 'frame')[6];
  const contents = before.filter((element) => element.id === frameId || element.frameId === frameId);
  expect(contents).toHaveLength(9);
  await expect.poll(async () => (await readMoved()).map(({ id }) => id)).toEqual(contents.map(({ id }) => id));
  expect(new Set((await readMoved()).map(({ by }) => `${by}`)).size).toBe(1);

  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(readElements).toEqual(before);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(page)).toBe(113);
  await expect(page.locator('.frame-name')).toHaveText(parts.map((name, index) => `${index + 1}${name}`));
});

test('says when a board does not load, tries again, and never shows a board that arrives late', async ({ page }) => {
  let isOffline = true;
  let releaseSlow = () => {};
  const slow = new Promise<void>((resolve) => (releaseSlow = resolve));
  await page.route('**/templates/brainstorm', (route) => (isOffline ? route.abort() : route.continue()));
  await page.route('**/templates/task-board', async (route) => {
    await slow;
    await route.continue();
  });
  await openBoard(page);
  await startButton(page).click();
  const insert = gallery(page).getByRole('button', { name: 'Insert on board' });
  await expect(gallery(page).getByRole('alert')).toContainText('did not load');
  await expect(insert).toBeDisabled();
  await page.keyboard.press('Enter');
  isOffline = false;
  await gallery(page).getByRole('button', { name: 'Try again' }).click();
  await expect(preview(page)).toContainText('Saturday market');
  expect(await elementCount(page)).toBe(0);

  await option(page, 'Task board').click();
  await expect(preview(page)).toHaveCount(0);
  await expect(insert).toBeDisabled();
  await option(page, 'Trip plan').click();
  await expect(insert).toBeEnabled();
  await expect(preview(page)).toContainText('Four days in Lisbon');
  const late = page.waitForResponse('**/templates/task-board');
  releaseSlow();
  await (await late).finished();
  await option(page, 'Task board').hover();
  await expect(preview(page)).not.toContainText('Moving to the new office');
  await expect(preview(page)).toContainText('Four days in Lisbon');

  await page.keyboard.press('Escape');
  await expect(gallery(page)).toHaveCount(0);
  await expect(startButton(page)).toBeFocused();
});

test('adds a template to a shared board, where an empty board shows no button', async ({ page: host, browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(host);
  await room.join(guest);
  await openBoard(host);
  await host.getByTestId('collaborate-button').click();
  await expect(host.getByTestId('live-board-button')).toBeVisible();
  await expect(startButton(host)).toHaveCount(0);
  await guest.goto(host.url());
  await expect(guest.getByRole('button', { name: 'Select', exact: true })).toBeVisible();
  await expect(startButton(guest)).toHaveCount(0);

  await openFromMenu(guest);
  await gallery(guest).getByRole('button', { name: 'Insert on board' }).click();
  await expect.poll(() => elementCount(host)).toBe(37);
  await guest.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(host)).toBe(0);
  await expect(startButton(host)).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  async function dragDown(page: Page, target: Locator, distance: number) {
    const { x, y, width, height } = (await target.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const move = (type: 'touchStart' | 'touchMove', offset: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: x + width / 2, y: y + height / 2 + offset }] });
    await move('touchStart', 0);
    for (let step = 1; step <= 8; step++) await move('touchMove', (distance * step) / 8);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  test('chooses with one tap, inserts the Full version, looks around the preview, closes when the sheet is dragged down, and makes a board', async ({ page }) => {
    await openBoard(page);
    await startButton(page).tap();
    await expect(preview(page)).toContainText('Saturday market');
    const search = gallery(page).getByRole('combobox');
    await expect(search).not.toBeFocused();
    const insert = gallery(page).getByRole('button', { name: 'Insert on board' });

    await search.tap();
    await search.fill('kanban');
    await expect(preview(page)).toHaveCount(0);
    await expect(insert).toHaveCount(0);
    await search.press('Enter');
    await expect(insert).toBeEnabled();
    await expect(search).not.toBeFocused();
    expect(await elementCount(page)).toBe(0);

    await search.tap();
    await search.fill('retro');
    await option(page, 'Team retro').tap();
    await expect(preview(page)).toContainText('How did this month go?');
    await gallery(page).getByRole('radio', { name: 'Full' }).tap();
    await expect(preview(page)).toContainText('April retro');

    const cancel = gallery(page).getByRole('button', { name: 'Cancel' });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(cancel).toBeVisible();
    await expect(search).toBeFocused();
    await expect(preview(page)).toContainText('April retro');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(cancel).toHaveCount(0);
    await expect(preview(page)).toContainText('April retro');
    await insert.tap();
    await expect(gallery(page)).toHaveCount(0);
    await expect.poll(() => elementCount(page)).toBe(113);

    await openFromMenu(page);
    await insert.tap({ trial: true });
    const above = (await preview(page).boundingBox())!.y;
    await dragDown(page, preview(page), 60);
    await expect.poll(async () => (await preview(page).boundingBox())!.y).toBeGreaterThan(above + 30);
    await expect(insert).toBeVisible();
    await dragDown(page, gallery(page).getByRole('status'), 450);
    await expect(gallery(page)).toHaveCount(0);
    await expect(page.getByTestId('app-menu-button')).toBeFocused();
    expect(await elementCount(page)).toBe(113);

    await page.getByRole('button', { name: 'My Board' }).tap();
    await page.getByRole('button', { name: 'New from template' }).tap();
    await option(page, 'Customer journey').tap();
    await gallery(page).getByRole('radio', { name: 'Full' }).tap();
    await gallery(page).getByRole('button', { name: 'Create board' }).tap();
    await expect(page.getByRole('button', { name: 'Customer journey' })).toBeVisible();
    await expect.poll(() => elementCount(page)).toBe(113);
    await expectWholeBoardInView(page);
  });
});

test('keeps a board as your own template, inserts it and brings back a deleted one', async ({ page }) => {
  await openPro(page);
  await openBoard(page);
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await expect(page.getByRole('menuitem', { name: 'Save as a template' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await pickTool(page, 'rectangle');
  await drag(page, [400, 300], [560, 400]);
  await expect.poll(() => elementCount(page)).toBe(1);
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByRole('menuitem', { name: 'Save as a template' }).click();
  await expect(page.getByText('Saved “My Board” as a template')).toBeVisible();

  await page.reload();
  await openFromMenu(page);
  await option(page, 'My Board').click();
  await gallery(page).getByRole('button', { name: 'Delete' }).click();
  await expect(option(page, 'My Board')).toHaveCount(0);
  await expect(gallery(page).getByRole('button', { name: 'Insert on board' })).toBeDisabled();
  await gallery(page).getByRole('button', { name: 'Undo' }).click();
  await expect(gallery(page).getByRole('status')).toHaveText('Kept in this browser');
  await gallery(page).getByRole('button', { name: 'Insert on board' }).click();
  await expect.poll(() => elementCount(page)).toBe(2);
});
