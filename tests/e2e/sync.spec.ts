import { expect, test, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { createSyncServer } from './helpers/sync-server';
import { drag, elementCount, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const SLOW = { timeout: 15_000 };

async function draw(page: Page, shape: string, [x, y]: [number, number]) {
  await pickTool(page, shape);
  await drag(page, [x, y], [x + 100, y + 80]);
}

const shapesOn = async (page: Page, name = 'My Board') =>
  (await savedBoards(page)).find((board) => board.name === name)?.elements.map(({ shape }) => shape).sort();
const namesOn = async (page: Page) => (await savedBoards(page)).map(({ name }) => name).sort();
const goOnline = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

async function accept(page: Page) {
  await page.getByRole('button', { name: 'Sync boards' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}


async function deleteOpenBoard(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await expect(page.getByRole('dialog')).toContainText('every device you sync');
  await page.getByRole('button', { name: 'Delete board' }).click();
}

async function addBoard(page: Page, name: string) {
  await page.getByRole('button', { name: 'My Board', exact: true }).click();
  await page.getByRole('button', { name: 'New board' }).click();
  await page.getByRole('textbox', { name: 'Board name' }).fill(name);
  await page.getByRole('button', { name: 'Create board' }).click();
  await expect.poll(() => elementCount(page)).toBe(0);
}

async function startWithBoard(browser: Parameters<ReturnType<typeof createSyncServer>['join']>[0]) {
  const server = createSyncServer();
  const first = await server.join(browser);
  first.account = null;
  await openBoard(first.page);
  await draw(first.page, 'rectangle', [300, 200]);
  await expect.poll(() => shapesOn(first.page)).toEqual(['rectangle']);
  first.account = 'sam';
  await first.page.reload();
  await expect(first.page.getByRole('dialog')).toContainText('1 board is only in this browser');
  expect(server.requests.filter(({ method }) => method !== 'GET')).toEqual([]);
  await accept(first.page);
  await expect.poll(() => server.boardsOf('sam').size).toBe(1);
  const [boardId] = server.boardsOf('sam').keys();
  await expect.poll(() => unsentCount(first.page)).toBe(0);
  return { server, first, boardId };
}

const readTable = <Row>(page: Page, table: string): Promise<Row[]> =>
  page.evaluate(
    (name) =>
      new Promise<never>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const reading = opening.result.transaction(name).objectStore(name).getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result as never);
          };
        };
      }),
    table,
  );

const changeRow = (page: Page, table: string, changes: object) =>
  page.evaluate(
    (change) =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const transaction = opening.result.transaction(change.table, 'readwrite');
          const rows = transaction.objectStore(change.table);
          const reading = rows.getAll();
          reading.onsuccess = () => rows.put({ ...reading.result[0], ...change.changes });
          transaction.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    { table, changes },
  );

const unsentCount = async (page: Page) =>
  (await readTable<{ unsentId?: string }>(page, 'syncMarks')).filter(({ unsentId }) => unsentId).length;

async function openOnSecondDevice(server: ReturnType<typeof createSyncServer>, browser: Parameters<typeof startWithBoard>[0]) {
  const second = await server.join(browser);
  await second.page.goto('/');
  await accept(second.page);
  await second.page.getByRole('button', { name: 'My Board', exact: true }).click();
  await second.page.getByRole('button', { name: 'My Board On another device' }).click();
  await expect.poll(() => elementCount(second.page)).toBe(1);
  return second;
}

test('two devices that drew offline both end with everything', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const second = await openOnSecondDevice(server, browser);

  first.isOffline = second.isOffline = true;
  await draw(first.page, 'ellipse', [500, 200]);
  await first.page.getByRole('button', { name: 'My Board', exact: true }).click();
  await first.page.getByRole('button', { name: 'Rename My Board' }).click();
  await first.page.getByRole('textbox', { name: 'Rename My Board' }).fill('Trip');
  await first.page.keyboard.press('Enter');
  await first.page.keyboard.press('Escape');
  await draw(second.page, 'diamond', [500, 400]);
  await expect.poll(() => unsentCount(first.page)).toBe(1);
  await expect.poll(() => unsentCount(second.page)).toBe(1);
  first.isOffline = second.isOffline = false;
  await goOnline(first.page);
  await expect.poll(() => server.shapesOf('sam', boardId)).toEqual(['ellipse', 'rectangle']);
  await goOnline(second.page);
  await expect.poll(() => elementCount(second.page)).toBe(3);
  await expect(second.page.getByRole('button', { name: 'Trip', exact: true })).toBeVisible();
  await first.page.reload();
  await expect.poll(() => elementCount(first.page)).toBe(3);
  expect(server.shapesOf('sam', boardId)).toEqual(['diamond', 'ellipse', 'rectangle']);
  expect(server.boardsOf('sam').size).toBe(1);
});

test('opening a board does not bring back what another device deleted', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['rectangle', 'star']);
  await expect.poll(() => unsentCount(first.page)).toBe(0);
  await first.page.close();
  server.change('sam', boardId, (ydoc) => {
    const elements = ydoc.getMap<{ shape: string }>('elements');
    for (const [id, { shape }] of elements) if (shape === 'star') elements.delete(id);
  });

  const reopened = await first.openTab();
  await openBoard(reopened);
  await expect.poll(() => elementCount(reopened)).toBe(1);
  await draw(reopened, 'ellipse', [500, 400]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['ellipse', 'rectangle']);
});

test('a damaged copy is never shown, and unsent work survives beside the synced board', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  first.isOffline = true;
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => unsentCount(first.page)).toBe(1);
  await changeRow(first.page, 'syncDocs', { doc: new Uint8Array([0, 0]) });
  first.isOffline = false;
  await first.page.reload();
  await expect.poll(() => namesOn(first.page)).toEqual(['My Board', 'My Board 2']);
  await expect.poll(() => shapesOn(first.page)).toEqual(['rectangle']);
  expect(await shapesOn(first.page, 'My Board 2')).toEqual(['rectangle', 'star']);
  expect(server.shapesOf('sam', boardId)).toEqual(['rectangle']);
});

test('an answer does not wipe a shape that is not saved yet', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  server.change('sam', boardId, (ydoc) => {
    const [[id, element]] = ydoc.getMap<object>('elements');
    ydoc.getMap('elements').set('far', { ...element, id: 'far', shape: 'cloud' });
    ydoc.getMap('elements').delete(id);
  });
  let release = () => {};
  const isDrawn = new Promise<void>((resolve) => (release = resolve));
  first.beforeAnswer = () => isDrawn;
  await goOnline(first.page);
  await draw(first.page, 'ellipse', [500, 200]);
  release();
  await expect.poll(() => shapesOn(first.page), SLOW).toEqual(['cloud', 'ellipse']);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'ellipse']);
});

test('a second tab that was open during the first upload keeps its drawing', async ({ browser }) => {
  const server = createSyncServer();
  const device = await server.join(browser);
  device.account = null;
  await openBoard(device.page);
  await draw(device.page, 'rectangle', [300, 200]);
  await expect.poll(() => shapesOn(device.page)).toEqual(['rectangle']);
  const other = await device.openTab();
  await openBoard(other);
  device.account = 'sam';
  await device.page.reload();
  await accept(device.page);
  await expect.poll(() => server.boardsOf('sam').size).toBe(1);
  const [boardId] = server.boardsOf('sam').keys();

  await draw(other, 'ellipse', [500, 200]);
  await expect.poll(() => elementCount(device.page)).toBe(2);
  await draw(device.page, 'diamond', [500, 400]);
  await expect.poll(() => elementCount(other)).toBe(3);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['diamond', 'ellipse', 'rectangle']);
});

test('what a tab with older code saved becomes a second copy', async ({ browser }) => {
  const { first } = await startWithBoard(browser);
  const [{ elements }] = await savedBoards(first.page);
  await changeRow(first.page, 'boards', { elements: [{ ...elements[0], id: 'old-tab', shape: 'star' }], updatedAt: Date.now() });
  await first.page.reload();
  await expect.poll(() => namesOn(first.page)).toEqual(['My Board', 'My Board 2']);
  await expect.poll(() => shapesOn(first.page)).toEqual(['rectangle']);
  expect(await shapesOn(first.page, 'My Board 2')).toEqual(['star']);
});

test('a board deleted on one device stays on another that has unsent work', async ({ browser }) => {
  const { server, first } = await startWithBoard(browser);
  await addBoard(first.page, 'Trip');
  await draw(first.page, 'star', [300, 200]);
  await expect.poll(() => server.boardsOf('sam').size, SLOW).toBe(2);
  const second = await openOnSecondDevice(server, browser);
  await second.page.getByRole('button', { name: 'My Board', exact: true }).click();
  await second.page.getByRole('button', { name: 'Trip On another device' }).click();
  await expect.poll(() => shapesOn(second.page, 'Trip')).toEqual(['star']);
  await expect.poll(() => unsentCount(second.page)).toBe(0);

  second.isOffline = true;
  await draw(second.page, 'ellipse', [500, 200]);
  await expect.poll(() => unsentCount(second.page)).toBe(1);
  await second.page.close();
  await deleteOpenBoard(first.page, 'Trip');
  await expect.poll(() => server.requests.some(({ method }) => method === 'DELETE'), SLOW).toBe(true);
  second.isOffline = false;
  const page = await second.openTab();
  await page.goto('/plan');
  await expect.poll(() => namesOn(page)).toContain('Trip (kept here)');
  expect(await shapesOn(page, 'Trip (kept here)')).toEqual(['ellipse', 'star']);
  await openBoard(page);
  await goOnline(page);
  await page.waitForTimeout(500);
  expect([...server.boardsOf('sam').values()].filter(({ isDeleted }) => !isDeleted)).toHaveLength(1);
});

test('a board deleted elsewhere leaves a closed browser, but not one that shows it', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const second = await openOnSecondDevice(server, browser);
  server.boardsOf('sam').get(boardId)!.isDeleted = true;

  const plan = await first.openTab();
  await first.page.close();
  await plan.goto('/plan');
  await expect.poll(async () => (await savedBoards(plan)).map(({ name, elements }) => [name, elements.length])).toEqual([['My Board', 0]]);

  const otherTab = await second.openTab();
  await otherTab.goto('/plan');
  await expect.poll(() => namesOn(otherTab)).toEqual(['My Board', 'My Board (kept here)']);
  await expect.poll(() => elementCount(second.page)).toBe(1);
});

test('nothing of one account goes to the next person who signs in', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  first.account = 'kim';
  await first.page.reload();
  await expect(first.page.locator('[data-board="true"]')).toBeVisible();
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => unsentCount(first.page)).toBe(1);
  await addBoard(first.page, 'Kim’s');
  await draw(first.page, 'cloud', [300, 200]);
  await expect.poll(() => shapesOn(first.page, 'Kim’s')).toEqual(['cloud']);
  await first.page.reload();
  await accept(first.page);
  await expect.poll(() => server.boardsOf('kim').size, SLOW).toBe(1);
  await goOnline(first.page);
  await expect.poll(() => unsentCount(first.page)).toBe(1);
  expect(server.boardsOf('kim').has(boardId)).toBe(false);
});

test('the owner is asked before work done while signed out reaches the account', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  first.account = null;
  await first.page.reload();
  await expect(first.page.locator('[data-board="true"]')).toBeVisible();
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => unsentCount(first.page)).toBe(1);

  first.account = 'sam';
  const before = server.requests.length;
  await first.page.reload();
  await expect(first.page.getByRole('dialog')).toContainText('“My Board” changed in this browser');
  await goOnline(first.page);
  expect(server.requests.slice(before).filter(({ method }) => method !== 'GET')).toEqual([]);
  await accept(first.page);
  await expect.poll(() => server.shapesOf('sam', boardId)).toEqual(['rectangle', 'star']);
});

test('signing out can remove synced boards here without deleting them from the account', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await draw(first.page, 'star', [500, 200]);
  await openAppMenu(first.page);
  await first.page.getByRole('menuitem', { name: 'Sign out' }).click();
  await first.page.getByRole('button', { name: 'Remove and sign out' }).click();
  await expect.poll(() => first.account).toBe(null);
  await expect.poll(async () => (await savedBoards(first.page)).map(({ elements }) => elements.length)).toEqual([0]);
  expect(server.shapesOf('sam', boardId)).toEqual(['rectangle', 'star']);
  expect(server.requests.some(({ method }) => method === 'DELETE')).toBe(false);
});

test('signing out offline keeps a board whose changes were not sent', async ({ browser }) => {
  const { first } = await startWithBoard(browser);
  first.isOffline = true;
  await draw(first.page, 'star', [500, 200]);
  await openAppMenu(first.page);
  await first.page.getByRole('menuitem', { name: 'Sign out' }).click();
  await first.page.getByRole('button', { name: 'Remove and sign out' }).click();
  await expect(first.page.getByText('1 board stayed in this browser')).toBeVisible();
  expect((await savedBoards(first.page)).map(({ elements }) => elements.length).sort()).toEqual([0, 2]);
});

test('a board the server cannot complete is sent whole once, then says it is not synced', async ({ browser }) => {
  const { server, first } = await startWithBoard(browser);
  server.refusal = 'resend';
  const before = server.requests.length;
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => server.requests.length - before, SLOW).toBe(2);
  await first.page.getByRole('button', { name: 'My Board', exact: true }).click();
  await expect(first.page.getByText('Not synced')).toBeVisible();
  expect(server.requests.length - before).toBe(2);
});

test('a synced board can be shared live and come back with both sides’ work', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const room = createSharedRoom();
  await room.join(first.page);
  await first.page.reload();
  await expect.poll(() => elementCount(first.page)).toBe(1);
  const guest = await (await browser.newContext()).newPage();
  await room.join(guest);
  await first.page.getByTestId('collaborate-button').click();
  await expect(first.page.getByTestId('collaboration-status-text')).toBeVisible();
  await guest.goto(first.page.url());
  await expect.poll(() => elementCount(guest)).toBe(1);

  server.change('sam', boardId, (ydoc) => {
    const [[, element]] = ydoc.getMap<object>('elements');
    ydoc.getMap('elements').set('phone', { ...element, id: 'phone', shape: 'cloud' });
  });
  await goOnline(first.page);
  await draw(guest, 'diamond', [500, 200]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'diamond', 'rectangle']);
  await first.page.reload();
  await expect.poll(() => elementCount(first.page)).toBe(2);
  await draw(first.page, 'star', [500, 400]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'diamond', 'rectangle', 'star']);

  await openAppMenu(first.page);
  await first.page.getByTestId('app-menu-leave-collaboration').click();
  await expect.poll(() => elementCount(first.page)).toBe(4);
  await expect.poll(() => elementCount(guest)).toBe(3);
});

test('what others draw in a room this board has left never enters it', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const room = createSharedRoom();
  await room.join(first.page);
  await first.page.reload();
  await expect.poll(() => elementCount(first.page)).toBe(1);
  await first.page.getByTestId('collaborate-button').click();
  await expect(first.page).toHaveURL(/\?room=/);
  await expect(first.page.getByTestId('collaboration-status-text')).toBeVisible();

  const privateTab = await first.openTab();
  await openBoard(privateTab);
  await draw(privateTab, 'ellipse', [500, 200]);
  await expect.poll(() => shapesOn(privateTab)).toEqual(['ellipse', 'rectangle']);
  await draw(first.page, 'star', [500, 400]);
  // Leaving sooner would drop the save that must not reach the board.
  await first.page.waitForTimeout(1_000);
  await openAppMenu(first.page);
  await first.page.getByTestId('app-menu-leave-collaboration').click();
  await expect.poll(() => elementCount(first.page)).toBe(2);
  await draw(first.page, 'cloud', [300, 400]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'ellipse', 'rectangle']);
});
