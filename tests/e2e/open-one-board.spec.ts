import { chromium, expect, test, type Page } from '@playwright/test';
import { drag, elementCount, openBoard, pickTool, savedBoards } from './utils';

async function addBoards(page: Page, count: number) {
  await openBoard(page);
  await page.evaluate(
    (total) =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const writing = opening.result.transaction('boards', 'readwrite');
          const shape = { id: 'shape', type: 'geometry', shape: 'rectangle', points: [[0, 0], [60, 40]], text: { children: [{ text: '' }] } };
          for (const number of Array(total).keys()) {
            const time = Date.now() + number;
            writing.objectStore('boards').put({ id: `${number}`, name: `Plan ${number}`, elements: [shape], viewport: { zoom: 1 }, createdAt: time, updatedAt: time });
          }
          writing.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    count,
  );
  await page.reload();
}

async function drawBox(page: Page, left: number) {
  await pickTool(page, 'rectangle');
  await drag(page, [left, 500], [left + 60, 560]);
}

const fillSpace = (page: Page) =>
  page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'boards') throw new DOMException('No space', 'QuotaExceededError');
      return put.apply(this, args);
    };
    Object.assign(window, { freeSpace: () => (IDBObjectStore.prototype.put = put) });
  });
const freeSpace = (page: Page) => page.evaluate(() => (window as unknown as { freeSpace: () => void }).freeSpace());

const openBoards = (page: Page) => page.getByRole('button', { name: /^(My Board|Plan \d+)/ }).first().click();
const countShapes = async (page: Page, name: string) => (await savedBoards(page)).find((board) => board.name === name)!.elements.length;

test('starting reads the drawing of the open board and no other', async ({ page }) => {
  await page.addInitScript(() => {
    const drawings = new Set<string>();
    Object.assign(window, { drawings });
    const note = (rows: unknown) => [rows].flat().forEach((row) => row && typeof row === 'object' && 'elements' in row && 'id' in row && drawings.add(String(row.id)));
    for (const source of [IDBObjectStore.prototype, IDBIndex.prototype]) {
      for (const method of ['get', 'getAll', 'openCursor'] as const) {
        const read = source[method] as (...args: unknown[]) => IDBRequest;
        Object.assign(source, {
          [method](this: unknown, ...args: unknown[]) {
            const request = read.apply(this, args);
            request.addEventListener('success', () => note(request.result instanceof IDBCursorWithValue ? request.result.value : request.result));
            return request;
          },
        });
      }
    }
  });
  await addBoards(page, 30);
  await openBoards(page);
  await expect(page.getByRole('button', { name: 'Plan 29', exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { drawings: Set<string> }).drawings.size)).toBe(1);
});

test('a board left and opened again at once still has its last shape', async ({ page }) => {
  await addBoards(page, 2);
  await openBoards(page);
  await page.getByRole('button', { name: 'Plan 0', exact: true }).click();
  await expect.poll(() => elementCount(page)).toBe(1);
  await drawBox(page, 300);
  await openBoards(page);
  await page.getByLabel('Boards').getByRole('button', { name: /^Plan \d$/ }).evaluateAll(([first, second]) => {
    (second as HTMLElement).click();
    (first as HTMLElement).click();
  });
  await expect(page.getByLabel('Boards')).toHaveCount(0);
  await expect.poll(() => elementCount(page)).toBe(2);
  await drawBox(page, 400);
  await expect.poll(() => countShapes(page, 'Plan 0')).toBe(3);
});

test('a shape drawn just before a reload is still there', async ({ page }) => {
  await openBoard(page);
  for (const [index, wait] of [0, 450, 480, 490, 500].entries()) {
    await drawBox(page, 300 + index * 80);
    await page.waitForTimeout(wait);
    await page.reload();
    await expect.poll(() => elementCount(page)).toBe(index + 1);
  }
});

test('with no space left, an edited board stays open until it is saved', async ({ page }) => {
  await addBoards(page, 2);
  await fillSpace(page);
  const before = await elementCount(page);
  await drawBox(page, 300);
  await openBoards(page);
  await page.getByRole('button', { name: 'Plan 1', exact: true }).click();
  await expect(page.getByText('Your last change is not saved yet')).toBeVisible();
  expect(await elementCount(page)).toBe(before + 1);

  await freeSpace(page);
  await openBoards(page);
  await page.getByRole('button', { name: 'Plan 1', exact: true }).click();
  await expect.poll(() => countShapes(page, 'My Board')).toBe(before + 1);
});

test('an old tab that could not save keeps its drawing beside newer work', async ({ page, context }) => {
  await openBoard(page);
  const oldTab = await context.newPage();
  await openBoard(oldTab);
  await fillSpace(oldTab);
  await drawBox(oldTab, 300);
  await oldTab.waitForTimeout(700);
  await freeSpace(oldTab);

  await page.bringToFront();
  for (const left of [300, 400, 500]) await drawBox(page, left);
  await expect.poll(() => countShapes(page, 'My Board')).toBe(3);

  await oldTab.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await oldTab.waitForTimeout(500);
  expect(await countShapes(page, 'My Board')).toBe(3);

  await oldTab.goto('about:blank');
  await page.reload();
  await expect.poll(() => elementCount(page)).toBe(3);
  expect((await savedBoards(page)).map(({ elements }) => elements.length).sort()).toEqual([1, 3]);
});

test('a shape that could not be saved survives renaming its board', async ({ page }) => {
  await addBoards(page, 1);
  await fillSpace(page);
  const before = await elementCount(page);
  await drawBox(page, 300);
  await page.waitForTimeout(700);
  await freeSpace(page);
  await openBoards(page);
  await page.getByRole('button', { name: 'Rename My Board' }).click();
  await page.getByRole('textbox', { name: 'Rename My Board' }).fill('Trip');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Plan 0', exact: true }).click();
  await expect(page.getByLabel('Boards')).toHaveCount(0);
  expect(await countShapes(page, 'Trip')).toBe(before + 1);
});

test('a shared link waits for an unsaved change and says so', async ({ page }) => {
  await openBoard(page);
  await fillSpace(page);
  await drawBox(page, 300);
  await page.waitForTimeout(700);
  await page.evaluate(() => history.pushState(null, '', '/?room=plan'));
  await expect(page.getByText('Your last change is not saved yet')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(await elementCount(page)).toBe(1);
});

test('a shape drawn just before following a link is there next time, once', async ({ baseURL }) => {
  // The headless shell never keeps a page for the Back button.
  const browser = await chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await openBoard(page);
  await drawBox(page, 300);
  await page.evaluate(() => location.assign('/pricing'));
  await page.waitForURL('**/pricing');

  const other = await context.newPage();
  await openBoard(other);
  await expect.poll(() => elementCount(other)).toBe(1);
  await other.close();

  await page.goBack();
  await drawBox(page, 500);
  await expect.poll(() => countShapes(page, 'My Board')).toBe(2);
  await page.reload();
  await expect.poll(async () => (await savedBoards(page)).map(({ elements }) => elements.length)).toEqual([2]);
  await browser.close();
});
