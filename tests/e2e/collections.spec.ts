import { expect, test, type Locator, type Page } from '@playwright/test';
import { addBoard, drag, elementCount, openBoard, openBoardsPage, pickTool, putRows, readTable, savedBoards } from './utils';

const card = (page: Page, name: string) => page.locator('[data-card]').filter({ hasText: name });
const tile = (page: Page, name: string) => page.locator('[data-tile]').filter({ hasText: name });
const switcher = (page: Page) => page.getByTestId('board-switcher');
const undo = (page: Page) => page.locator('[data-sonner-toast]').getByRole('button', { name: 'Undo' }).click();
const hasLanded = (page: Page) => expect(page.locator('[data-card] [data-open]:focus')).toHaveCount(1);

async function dragOnto(page: Page, board: Locator, target: Locator) {
  const from = (await board.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 90, from.y + 60);
  await page.mouse.down();
  await page.mouse.move(from.x + 70, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
}

async function openWithBoards(page: Page, names: string[]) {
  await openBoard(page);
  for (const name of names) await addBoard(page, name);
  await openBoardsPage(page);
  await expect(page.locator('[data-card]')).toHaveCount(names.length + 1);
  await hasLanded(page);
}

test('boards dragged onto a collection and a tag stay there, and deleting the collection keeps them', async ({ page }) => {
  await openWithBoards(page, ['Lisbon', 'Porto']);
  await dragOnto(page, card(page, 'Lisbon'), page.getByRole('button', { name: 'New collection' }));
  await page.keyboard.type('Travel');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Moved “Lisbon” to Travel')).toBeVisible();

  await card(page, 'Lisbon').locator('[data-open]').focus();
  await page.keyboard.press('t');
  await page.keyboard.type('client');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(card(page, 'Lisbon')).toContainText('client');

  for (const name of ['Lisbon', 'Porto']) await card(page, name).getByRole('checkbox').click();
  await dragOnto(page, card(page, 'Porto'), tile(page, 'Travel'));
  await expect(tile(page, 'Travel')).toContainText('2');
  await undo(page);
  await expect(tile(page, 'Travel')).toContainText('1');
  await dragOnto(page, card(page, 'Porto'), page.getByRole('button', { name: 'client', exact: true }));
  await expect(card(page, 'Porto')).toContainText('client');

  await tile(page, 'Travel').locator('[data-go]').click();
  await expect(page.locator('[data-card]')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('[data-card]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(tile(page, 'Travel')).toContainText('1');
  await page.getByRole('button', { name: 'client', exact: true }).click();
  await expect(page.locator('[data-card]')).toHaveCount(2);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'More for Travel' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(tile(page, 'Travel')).toHaveCount(0);
  await expect(page.locator('[data-card]')).toHaveCount(3);
  expect(await savedBoards(page)).toHaveLength(3);
  await undo(page);
  await expect(tile(page, 'Travel')).toContainText('1');
});

test('a board can be made, moved, tagged, found and opened without a mouse', async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press('b');
  await hasLanded(page);

  await page.keyboard.press('n');
  await expect(page.getByRole('textbox', { name: 'Board name' })).toBeFocused();
  await page.keyboard.type('Lisbon');
  await page.keyboard.press('Enter');
  await expect(switcher(page)).toHaveText('Lisbon');
  await expect.poll(() => elementCount(page)).toBe(0);
  await expect(page.locator('[data-library-page]')).toHaveCount(0);

  await page.keyboard.press('b');
  await expect(card(page, 'Lisbon').locator('[data-open]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(card(page, 'My Board').locator('[data-open]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');

  await page.keyboard.press('m');
  await page.keyboard.type('Travel');
  await page.keyboard.press('Enter');
  await expect(tile(page, 'Travel')).toContainText('1');
  await page.keyboard.press('t');
  await page.keyboard.type('client');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(card(page, 'Lisbon')).toContainText('client');

  await page.keyboard.press('F2');
  await page.keyboard.type('Porto');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Porto').locator('[data-open]')).toBeFocused();
  await page.keyboard.press('z');
  await expect(card(page, 'Lisbon').locator('[data-open]')).toBeFocused();
  await page.keyboard.press('z');
  await expect(card(page, 'Lisbon')).not.toContainText('client');
  await expect(tile(page, 'Travel')).toContainText('1');

  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Select Lisbon' })).toBeChecked();
  await page.keyboard.press('Escape');

  await page.keyboard.press('/');
  await page.keyboard.type('my b');
  await expect(page.locator('[data-card]')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(switcher(page)).toHaveText('My Board');
});

test('taking a move back never takes back the drawing underneath', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [400, 250], [600, 400]);
  await expect.poll(() => elementCount(page)).toBe(1);
  await openBoardsPage(page);
  await hasLanded(page);
  await page.keyboard.press('m');
  await page.keyboard.type('Travel');
  await page.keyboard.press('Enter');
  await expect(tile(page, 'Travel')).toContainText('1');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 'Travel')).toHaveCount(0);
  expect(await elementCount(page)).toBe(1);
});

test('a tag can be taken back at once, and Enter finishes its new name', async ({ page }) => {
  await openWithBoards(page, ['Porto']);
  const tagPorto = async () => {
    await page.keyboard.press('t');
    await page.keyboard.type('client');
    await page.keyboard.press('Enter');
    await expect(card(page, 'Porto')).toContainText('client');
  };
  await tagPorto();
  await undo(page);
  await expect(card(page, 'Porto')).not.toContainText('client');
  await page.keyboard.press('Escape');

  await card(page, 'Porto').locator('[data-open]').focus();
  await tagPorto();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'client', exact: true }).click();
  await page.getByRole('button', { name: 'Edit the tag client' }).click();
  await page.getByRole('textbox', { name: 'Tag name' }).fill('customer');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Porto')).toContainText('customer');
  await expect(page.getByRole('textbox', { name: 'Tag name' })).toHaveCount(0);
});

test('a picture grows to where its drawing is on the board', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [200, 500], [320, 600]);
  await expect.poll(async () => (await readTable(page, 'pictures')).length, { timeout: 15_000 }).toBe(1);
  await openBoardsPage(page);
  await hasLanded(page);
  await page.evaluate(() => {
    const note = () => {
      const drawing = document.querySelector('[data-flyer] > *')?.getBoundingClientRect();
      if (drawing) document.body.dataset.landed = JSON.stringify([drawing.x + drawing.width / 2, drawing.y + drawing.height / 2, drawing.width]);
      requestAnimationFrame(note);
    };
    note();
  });
  await card(page, 'My Board').locator('[data-open]').click();
  await expect(page.locator('[data-flyer]')).toHaveCount(0);
  const [x, y, width] = JSON.parse((await page.locator('body').getAttribute('data-landed'))!);
  expect(Math.abs(x - 260)).toBeLessThan(3);
  expect(Math.abs(y - 550)).toBeLessThan(3);
  expect(Math.abs(width - 360)).toBeLessThan(3);
});

test('boards with pen strokes or mind map emojis get a picture', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'Freehand');
  await drag(page, [200, 400], [500, 600]);
  const topic = { children: [{ text: 'Trip' }] };
  const mindMap = { id: 'mind', type: 'mindmap', isRoot: true, points: [[0, 0]], width: 60, height: 24, data: { topic, emojis: [{ name: '🌍' }] }, children: [] };
  await putRows(page, 'boards', [{ id: 'mind', name: 'Mind', elements: [mindMap], viewport: { zoom: 1 }, createdAt: 1, updatedAt: 1 }]);
  await page.reload();
  const countDrawn = async () => (await readTable<{ blob?: Blob }>(page, 'pictures')).filter(({ blob }) => blob).length;
  await expect.poll(countDrawn, { timeout: 15_000 }).toBe(2);
});

test('a board from a template shows the whole template, in the collection it was made in', async ({ page }) => {
  await openWithBoards(page, []);
  await page.getByRole('button', { name: 'New collection' }).click();
  await page.keyboard.type('Work');
  await page.keyboard.press('Enter');
  await tile(page, 'Work').locator('[data-go]').click();
  await expect(page.getByText('Nothing in here yet')).toBeVisible();
  await page.keyboard.press('n');
  await page.getByRole('button', { name: 'All templates' }).click();
  await page.getByRole('textbox', { name: 'Board name' }).fill('Plan B');
  await page.getByRole('textbox', { name: 'Find a template' }).fill('architecture');
  await page.getByRole('button', { name: 'System design' }).click();
  await expect(switcher(page)).toHaveText('Plan B');
  await expect.poll(() => elementCount(page)).toBe(14);
  await page.keyboard.press('b');
  await expect(tile(page, 'Work')).toContainText('1');
});

test('a new board opens after the Boards page was refreshed', async ({ page }) => {
  await openWithBoards(page, []);
  await page.reload();
  await expect(card(page, 'My Board')).toBeVisible();
  await page.keyboard.press('n');
  await page.getByRole('button', { name: 'System design' }).click();
  await expect(switcher(page)).toHaveText('System design');
  await expect(page.locator('[data-library-page]')).toHaveCount(0);
  await pickTool(page, 'rectangle');
});

test('turning round on the way lands where the last press said', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [400, 300], [560, 400]);
  await addBoard(page, 'Lisbon');
  await page.keyboard.press('b');
  await hasLanded(page);

  await card(page, 'My Board').locator('[data-open]').click();
  await page.waitForTimeout(80);
  await page.keyboard.press('b');
  await hasLanded(page);
  await expect(page.locator('[data-library-page]')).toHaveCSS('opacity', '1');

  await page.keyboard.press('b');
  await page.waitForTimeout(80);
  await page.keyboard.press('b');
  await page.waitForTimeout(80);
  await page.keyboard.press('b');
  await expect(page.locator('[data-library-page]')).toHaveCount(0);
  await pickTool(page, 'rectangle');
  await drag(page, [400, 300], [560, 400]);
  await expect.poll(() => elementCount(page)).toBeGreaterThan(0);
});

test('a long list shows every board once, also when one changes on the way', async ({ page }) => {
  await openBoard(page);
  const changeBoards = (names: string[], updatedAt: number) =>
    putRows(page, 'boards', names.map((name) => ({ id: name, name, elements: [], viewport: { zoom: 1 }, createdAt: updatedAt, updatedAt })));
  const names = Array.from({ length: 300 }, (_, index) => `Plan ${index}`);
  await changeBoards(names, 1_000);
  await page.reload();
  await openBoardsPage(page);
  const seen = new Set<string>();
  const look = async () => {
    for (const label of await page.locator('[data-card] [data-open]').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-open')!))) seen.add(label);
    expect(await page.locator('[data-card]').count()).toBeLessThan(150);
    await page.mouse.wheel(0, 500);
  };
  await page.mouse.move(600, 500);
  for (const _ of names.slice(0, 5)) await look();
  await changeBoards(['Plan 250'], 2_000);
  await expect.poll(async () => look().then(() => names.filter((name) => !seen.has(name))), { timeout: 20_000, intervals: [50] }).toEqual(['Plan 250']);
  await page.keyboard.press('/');
  await page.keyboard.type('Plan 250');
  await expect(page.locator('[data-card]')).toHaveCount(1);
});

test('a damaged board or damaged collections never take the other boards away', async ({ page }) => {
  await openBoard(page);
  await putRows(page, 'boards', [{ id: 'broken', name: 'Broken', elements: [null], viewport: { zoom: 1 }, createdAt: Date.now(), updatedAt: Date.now() }]);
  await putRows(page, 'collections', [{ ownerId: 'local', docId: 'broken', doc: new Uint8Array([1, 2, 3, 4, 5]) }]);
  await page.reload();
  await expect.poll(async () => (await readTable(page, 'pictures')).length, { timeout: 15_000 }).toBe(2);
  await openBoardsPage(page);
  await expect(card(page, 'My Board')).toBeVisible();
  await expect(card(page, 'Broken')).toBeVisible();
});
