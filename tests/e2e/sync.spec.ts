import { expect, test, type Browser, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { createSyncServer } from './helpers/sync-server';
import {
  addBoard,
  drag,
  elementCount,
  leaveBoardsPage,
  openAppMenu,
  openBoard,
  openBoardsPage,
  pickFromCard,
  pickTool,
  readTable,
  renameBoard,
  savedBoards,
  switchBoard,
} from './utils';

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
  await page.getByRole('dialog').getByRole('button', { name: 'Sync boards' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function deleteBoard(page: Page, name: string) {
  await openBoardsPage(page);
  await pickFromCard(page, name, 'Delete');
  await expect(page.getByRole('alertdialog')).toContainText('every device you sync');
  await page.getByRole('button', { name: 'Delete board' }).click();
  await leaveBoardsPage(page);
}

async function openFromCloud(page: Page, name: string) {
  await openBoardsPage(page);
  await page.locator('[data-card]').filter({ hasText: `${name}On another device` }).getByRole('button', { name, exact: true }).click();
}

async function startAsGuest(browser: Browser) {
  const server = createSyncServer();
  const device = await server.join(browser);
  device.account = null;
  await openBoard(device.page);
  await draw(device.page, 'rectangle', [300, 200]);
  await expect.poll(() => shapesOn(device.page)).toEqual(['rectangle']);
  return { server, device };
}

async function startWithBoard(browser: Browser) {
  const { server, device: first } = await startAsGuest(browser);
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

async function shareLive(page: Page) {
  const room = createSharedRoom();
  await room.join(page);
  await page.reload();
  await expect.poll(() => elementCount(page)).toBe(1);
  await page.getByTestId('collaborate-button').click();
  await expect(page).toHaveURL(/\?room=/);
  await expect(page.getByTestId('live-board-button')).toBeVisible();
  return room;
}

async function leaveRoom(page: Page) {
  await page.getByTestId('live-board-button').click();
  await page.getByTestId('collaboration-leave-button').click();
  await expect(page).not.toHaveURL(/room=/);
}

const changeRow = (page: Page, table: string, boardId: string, changes: object) =>
  page.evaluate(
    (change) =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const transaction = opening.result.transaction(change.table, 'readwrite');
          const rows = transaction.objectStore(change.table);
          const reading = rows.get(change.boardId);
          reading.onsuccess = () => rows.put({ ...reading.result, ...change.changes });
          transaction.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    { table, boardId, changes },
  );

const DAMAGED = new Uint8Array([9, 9, 9, 9]);
const damageDoc = (page: Page, boardId: string) => changeRow(page, 'syncDocs', boardId, { doc: DAMAGED });

const unsentCount = async (page: Page) =>
  (await readTable<{ unsentId?: string }>(page, 'syncMarks')).filter(({ unsentId }) => unsentId).length;

async function openOnSecondDevice(server: ReturnType<typeof createSyncServer>, browser: Browser) {
  const second = await server.join(browser);
  await second.page.goto('/');
  await accept(second.page);
  await openFromCloud(second.page, 'My Board');
  await expect.poll(() => elementCount(second.page)).toBe(1);
  return second;
}

test('welcomes someone to Pro before asking to sync', async ({ browser }) => {
  const { device } = await startAsGuest(browser);
  device.account = 'sam';
  await device.page.goto('/?pro=paid');
  const welcome = device.page.getByRole('dialog', { name: 'Welcome to Pro' });
  const offer = device.page.getByRole('dialog', { name: 'Sync the boards in this browser?' });
  await expect(welcome).toBeVisible();
  await expect(offer).toHaveCount(0);
  await welcome.getByRole('link', { name: 'Start drawing' }).click();
  await expect(offer).toBeVisible();
  await expect(welcome).toHaveCount(0);
});

test('two devices that drew offline both end with everything', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const second = await openOnSecondDevice(server, browser);

  first.isOffline = second.isOffline = true;
  await draw(first.page, 'ellipse', [500, 200]);
  await renameBoard(first.page, 'My Board', 'Trip');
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
  await damageDoc(first.page, boardId);
  await draw(first.page, 'cloud', [500, 400]);
  await expect.poll(() => shapesOn(first.page)).toEqual(['cloud', 'rectangle', 'star']);
  first.isOffline = false;
  await first.page.reload();
  await expect.poll(() => namesOn(first.page)).toEqual(['My Board', 'My Board 2']);
  await expect.poll(() => shapesOn(first.page)).toEqual(['rectangle']);
  expect(await shapesOn(first.page, 'My Board 2')).toEqual(['cloud', 'rectangle', 'star']);
  expect(server.shapesOf('sam', boardId)).toEqual(['rectangle']);
});

test('an answer does not wipe a shape that is not saved yet', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  server.change('sam', boardId, (ydoc) => {
    const [[id, element]] = ydoc.getMap<object>('elements');
    ydoc.getMap('elements').set('far', { ...element, id: 'far', shape: 'cloud' });
    ydoc.getMap('elements').delete(id);
  });
  const drawn = Promise.withResolvers<void>();
  first.beforeAnswer = () => drawn.promise;
  await goOnline(first.page);
  await draw(first.page, 'ellipse', [500, 200]);
  drawn.resolve();
  await expect.poll(() => shapesOn(first.page), SLOW).toEqual(['cloud', 'ellipse']);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'ellipse']);
});

test('a second tab that was open during the first upload keeps its drawing', async ({ browser }) => {
  const { server, device } = await startAsGuest(browser);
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
  const { first, boardId } = await startWithBoard(browser);
  const [{ elements }] = await savedBoards(first.page);
  await changeRow(first.page, 'boards', boardId, { elements: [{ ...elements[0], id: 'old-tab', shape: 'star' }], updatedAt: Date.now() });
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
  await openFromCloud(second.page, 'Trip');
  await expect.poll(() => shapesOn(second.page, 'Trip')).toEqual(['star']);
  await expect.poll(() => unsentCount(second.page)).toBe(0);

  second.isOffline = true;
  await draw(second.page, 'ellipse', [500, 200]);
  await expect.poll(() => unsentCount(second.page)).toBe(1);
  await second.page.close();
  await deleteBoard(first.page, 'Trip');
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

  const [{ elements }] = (await savedBoards(first.page)).filter(({ name }) => name === 'My Board');
  await changeRow(first.page, 'boards', boardId, { elements: elements.slice(0, 1), updatedAt: 1 });
  await switchBoard(first.page, 'My Board');
  await expect.poll(() => namesOn(first.page)).toEqual(['Kim’s', 'My Board', 'My Board 2']);
  await damageDoc(first.page, boardId);
  await draw(first.page, 'diamond', [500, 400]);
  await expect.poll(async () => (await readTable(first.page, 'syncMarks')).length).toBe(1);
  await goOnline(first.page);
  await first.page.waitForTimeout(1_000);
  expect(server.boardsOf('kim').size).toBe(1);
});

async function sortInto(page: Page, board: string, collection: string) {
  await openBoardsPage(page);
  await pickFromCard(page, board, 'Collection');
  await page.keyboard.type(collection);
  await page.keyboard.press('Enter');
  await expect(page.getByText(`Moved “${board}” to ${collection}`)).toBeVisible();
  await leaveBoardsPage(page);
}

const tile = (page: Page, name: string) => page.locator('[data-tile]').filter({ hasText: name });

test('collections follow the account to another device, and never reach the next person', async ({ browser }) => {
  test.slow();
  const { server, device: laptop } = await startAsGuest(browser);
  await sortInto(laptop.page, 'My Board', 'Travel');
  laptop.account = 'sam';
  await laptop.page.reload();
  await accept(laptop.page);
  await expect.poll(() => server.collections.has('sam')).toBe(true);

  const phone = await server.join(browser);
  await phone.page.goto('/');
  await accept(phone.page);
  await openBoardsPage(phone.page);
  await expect(tile(phone.page, 'Travel')).toContainText('1');
  await leaveBoardsPage(phone.page);

  phone.isOffline = true;
  await addBoard(phone.page, 'Porto');
  await sortInto(phone.page, 'Porto', 'Work');
  await addBoard(laptop.page, 'Oslo');
  await sortInto(laptop.page, 'Oslo', 'Home');
  phone.isOffline = false;
  await goOnline(phone.page);
  await expect.poll(() => server.collections.get('sam')!.ydoc.getMap('collections').size, SLOW).toBe(3);
  await goOnline(laptop.page);
  await openBoardsPage(laptop.page);
  for (const name of ['Travel', 'Work', 'Home']) await expect(tile(laptop.page, name)).toBeVisible();

  laptop.account = 'kim';
  const asked: string[] = [];
  await laptop.page.route('**/api/auth/get-session', (route) => (asked.push(route.request().url()) === 2 ? route.abort() : route.fallback()));
  await laptop.page.reload();
  await expect(laptop.page.locator('[data-card]').first()).toBeVisible();
  await expect(tile(laptop.page, 'Travel')).toHaveCount(0);
  await leaveBoardsPage(laptop.page);
  await addBoard(laptop.page, 'Kim’s');
  await sortInto(laptop.page, 'Kim’s', 'Mine');
  await draw(laptop.page, 'cloud', [300, 200]);
  await expect.poll(() => shapesOn(laptop.page, 'Kim’s')).toEqual(['cloud']);
  await laptop.page.reload();
  await accept(laptop.page);
  await expect.poll(() => server.collections.get('kim')?.ydoc.getMap('collections').size, SLOW).toBe(1);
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

test('a damaged board edited while signed out still syncs for its owner', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  first.account = null;
  await first.page.reload();
  await expect.poll(() => elementCount(first.page)).toBe(1);
  await damageDoc(first.page, boardId);
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => shapesOn(first.page)).toEqual(['rectangle', 'star']);

  first.account = 'sam';
  await first.page.reload();
  await accept(first.page);
  await expect.poll(async () => (await namesOn(first.page)).length, SLOW).toBe(2);
  await goOnline(first.page);
  await expect.poll(() => [...server.boardsOf('sam').keys()].flatMap((id) => server.shapesOf('sam', id))).toContain('star');
});

test('deleting the account keeps its boards here, and out of the next account', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await first.page.route('**/api/auth/delete-user', (route) => route.fulfill({ json: { success: true } }));
  server.change('sam', boardId, (ydoc) => {
    const [[, element]] = ydoc.getMap<object>('elements');
    ydoc.getMap('elements').set('phone', { ...element, id: 'phone', shape: 'cloud' });
  });
  await first.page.goto('/plan');
  await expect.poll(() => server.requests.filter(({ method }) => method === 'POST').length).toBe(2);
  await first.page.getByRole('button', { name: 'Delete my account' }).click();
  await first.page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
  await expect.poll(async () => (await readTable(first.page, 'syncMarks')).length).toBe(0);
  expect(await shapesOn(first.page)).toEqual(['cloud', 'rectangle']);

  first.account = null;
  await openBoard(first.page);
  await addBoard(first.page, 'Kim’s');
  await draw(first.page, 'star', [300, 200]);
  await expect.poll(() => shapesOn(first.page, 'Kim’s')).toEqual(['star']);
  first.account = 'kim';
  await first.page.reload();
  await expect(first.page.getByRole('dialog')).toContainText('1 board is only in this browser');
  await accept(first.page);
  await expect.poll(() => server.boardsOf('kim').size).toBe(1);
  expect(server.boardsOf('kim').has(boardId)).toBe(false);
});

test('signing out can remove synced boards here without deleting them from the account', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await draw(first.page, 'star', [500, 200]);
  await openAppMenu(first.page);
  await first.page.getByTestId('app-menu-account-trigger').click();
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
  await first.page.getByTestId('app-menu-account-trigger').click();
  await first.page.getByRole('menuitem', { name: 'Sign out' }).click();
  await first.page.getByRole('button', { name: 'Remove and sign out' }).click();
  await expect(first.page.getByText('1 board stayed in this browser')).toBeVisible();
  expect((await savedBoards(first.page)).map(({ elements }) => elements.length).sort()).toEqual([0, 2]);
});

test('a board the server cannot complete is sent whole once, then waits until it changes', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  server.refusal = 'resend';
  const before = server.requests.length;
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => server.requests.length - before, SLOW).toBe(2);
  await openBoardsPage(first.page);
  await expect(first.page.locator('[data-card]').getByText('Not synced')).toBeVisible();
  expect(server.requests.length - before).toBe(2);
  await leaveBoardsPage(first.page);

  const postsOf = (isWanted: (id?: string) => boolean) =>
    server.requests.filter(({ method, boardId: id }) => method === 'POST' && isWanted(id)).length;
  await addBoard(first.page, 'Trip');
  await expect.poll(() => postsOf((id) => id === boardId)).toBe(5);
  await draw(first.page, 'cloud', [300, 200]);
  await expect.poll(() => postsOf((id) => id !== boardId), SLOW).toBe(1);
  await draw(first.page, 'ellipse', [500, 200]);
  await expect.poll(() => postsOf((id) => id !== boardId), SLOW).toBe(2);
  expect(postsOf((id) => id === boardId)).toBe(5);
});

test('one board that cannot be read does not hold back the others', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  first.isOffline = true;
  await addBoard(first.page, 'Trip');
  await draw(first.page, 'star', [300, 200]);
  await expect.poll(() => shapesOn(first.page, 'Trip')).toEqual(['star']);
  await addBoard(first.page, 'Work');
  await draw(first.page, 'star', [300, 200]);
  await expect.poll(() => unsentCount(first.page), SLOW).toBe(2);
  const [damaged, other] = (await readTable<{ boardId: string }>(first.page, 'syncMarks')).map((mark) => mark.boardId).filter((id) => id !== boardId);
  await first.page.goto('/plan');
  await damageDoc(first.page, damaged);
  first.isOffline = false;
  await goOnline(first.page);
  await expect.poll(() => server.boardsOf('sam').has(other)).toBe(true);
});

test('a refusal for too many requests is followed by another try', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await first.page.clock.install();
  server.refusal = 'too-many';
  const before = server.requests.length;
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => server.requests.length - before, SLOW).toBe(1);
  server.refusal = undefined;
  await first.page.waitForTimeout(500);
  await first.page.clock.fastForward(61_000);
  await expect.poll(() => server.shapesOf('sam', boardId)).toEqual(['rectangle', 'star']);

  await expect.poll(() => unsentCount(first.page)).toBe(0);
  await changeRow(first.page, 'syncMarks', boardId, { unsentId: 'full', problem: 'full' });
  server.refusal = 'too-many';
  const sent = () => server.requests.filter(({ method }) => method === 'POST').length;
  const sentBefore = sent();
  await goOnline(first.page);
  await expect.poll(() => sent() - sentBefore).toBe(1);
  const asked = server.requests.length;
  await first.page.waitForTimeout(500);
  await first.page.clock.fastForward(61_000);
  await expect.poll(() => server.requests.length).toBeGreaterThan(asked);
  await first.page.waitForTimeout(500);
  expect(sent() - sentBefore).toBe(1);
});

test('a browser too old to sync says so instead of waiting', async ({ browser }) => {
  const { page } = await createSyncServer().join(browser);
  await page.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await page.goto('/plan');
  await expect(page.getByText('Nothing is synced from this browser')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sync boards' })).toHaveCount(0);
});

test('renaming a board keeps its undo steps', async ({ browser }) => {
  const { first } = await startWithBoard(browser);
  await draw(first.page, 'star', [500, 200]);
  await expect.poll(() => unsentCount(first.page)).toBe(1);
  await renameBoard(first.page, 'My Board', 'Trip');
  await expect.poll(() => namesOn(first.page)).toEqual(['Trip']);
  await first.page.waitForTimeout(500);
  await first.page.getByTestId('undo-button').click();
  await expect.poll(() => elementCount(first.page)).toBe(1);
});

async function startUnsynced(browser: Browser) {
  const { server, device } = await startAsGuest(browser);
  device.account = 'sam';
  await device.page.reload();
  await device.page.getByRole('button', { name: 'Not now' }).click();
  await expect(device.page.getByRole('dialog')).toHaveCount(0);
  return { server, device };
}

async function openOfferInPlan(device: Awaited<ReturnType<ReturnType<typeof createSyncServer>['join']>>) {
  const plan = await device.openTab();
  await plan.goto('/plan');
  await plan.getByRole('button', { name: 'Sync boards' }).click();
  await expect(plan.getByRole('dialog')).toBeVisible();
  return plan;
}

test('a shape that could not be saved survives the first sync', async ({ browser }) => {
  const { device } = await startUnsynced(browser);
  await device.page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== 'boards') return put.apply(this, args);
      Object.assign(window, { hasFailed: true });
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await draw(device.page, 'star', [500, 200]);
  await device.page.waitForFunction(() => 'hasFailed' in window);
  await accept(await openOfferInPlan(device));
  await expect.poll(async () => (await readTable(device.page, 'syncMarks')).length).toBe(1);
  await device.page.waitForTimeout(1_000);
  expect(await elementCount(device.page)).toBe(2);
});

test('drawing after leaving your own shared board survives its first sync', async ({ browser }) => {
  const { device } = await startUnsynced(browser);
  await shareLive(device.page);
  await leaveRoom(device.page);
  await expect.poll(() => elementCount(device.page)).toBe(1);
  await draw(device.page, 'cloud', [900, 500]);
  await expect.poll(() => shapesOn(device.page)).toEqual(['cloud', 'rectangle']);
  const plan = await openOfferInPlan(device);
  await draw(device.page, 'star', [500, 200]);
  await accept(plan);
  await expect.poll(async () => (await readTable(device.page, 'syncMarks')).length).toBe(1);
  await device.page.waitForTimeout(1_000);
  expect(await elementCount(device.page)).toBe(3);
});

test('what was drawn only in a room stays out of a board that syncs after leaving it', async ({ browser }) => {
  const { server, device } = await startUnsynced(browser);
  await shareLive(device.page);
  const privateTab = await device.openTab();
  await openBoard(privateTab);
  await draw(privateTab, 'ellipse', [500, 200]);
  await expect.poll(() => shapesOn(privateTab)).toEqual(['ellipse', 'rectangle']);
  await privateTab.close();
  await draw(device.page, 'star', [500, 400]);
  await device.page.waitForTimeout(1_000);
  await leaveRoom(device.page);

  await accept(await openOfferInPlan(device));
  await expect.poll(() => server.boardsOf('sam').size).toBe(1);
  await device.page.waitForTimeout(1_000);
  await draw(device.page, 'cloud', [300, 400]);
  const [boardId] = server.boardsOf('sam').keys();
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'ellipse', 'rectangle']);
});

test('drawing after leaving someone else’s room survives the first sync', async ({ browser }) => {
  const { first } = await startWithBoard(browser);
  await createSharedRoom().join(first.page);
  await first.page.goto('/?room=their-room');
  await expect(first.page.getByTestId('live-board-button')).toBeVisible();
  await expect.poll(() => namesOn(first.page)).toContain('Shared board');
  await leaveRoom(first.page);
  await draw(first.page, 'cloud', [300, 200]);
  await expect.poll(() => shapesOn(first.page, 'Shared board')).toEqual(['cloud']);
  await draw(first.page, 'star', [500, 200]);
  await goOnline(first.page);
  await expect.poll(async () => (await readTable(first.page, 'syncMarks')).length).toBe(2);
  await first.page.waitForTimeout(1_000);
  expect(await elementCount(first.page)).toBe(2);
});

test('drawing on another board while a room is still closing is kept', async ({ browser }) => {
  const { first } = await startWithBoard(browser);
  await addBoard(first.page, 'Trip');
  await draw(first.page, 'star', [300, 200]);
  await expect.poll(() => shapesOn(first.page, 'Trip')).toEqual(['star']);
  await shareLive(first.page);
  await first.page.route(({ searchParams }) => searchParams.has('_rsc'), async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    await route.continue();
  });
  await switchBoard(first.page, 'My Board');
  await expect(first.page.getByRole('button', { name: 'My Board', exact: true })).toBeVisible();
  await draw(first.page, 'ellipse', [500, 400]);
  await expect(first.page).not.toHaveURL(/room=/);
  await first.page.waitForTimeout(1_000);
  expect(await elementCount(first.page)).toBe(2);
  expect(await shapesOn(first.page)).toEqual(['ellipse', 'rectangle']);
});

test('a synced board can be shared live and come back with both sides’ work', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  const room = await shareLive(first.page);
  const guest = await (await browser.newContext()).newPage();
  await room.join(guest);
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

  await leaveRoom(first.page);
  await expect.poll(() => elementCount(first.page)).toBe(4);
  await expect.poll(() => elementCount(guest)).toBe(3);
});

test('what others draw in a room this board has left never enters it', async ({ browser }) => {
  const { server, first, boardId } = await startWithBoard(browser);
  await shareLive(first.page);

  const privateTab = await first.openTab();
  await openBoard(privateTab);
  await draw(privateTab, 'ellipse', [500, 200]);
  await expect.poll(() => shapesOn(privateTab)).toEqual(['ellipse', 'rectangle']);
  await draw(first.page, 'star', [500, 400]);
  // Leaving sooner would drop the save that must not reach the board.
  await first.page.waitForTimeout(1_000);
  await leaveRoom(first.page);
  await expect.poll(() => elementCount(first.page)).toBe(2);
  await draw(first.page, 'cloud', [300, 400]);
  await expect.poll(() => server.shapesOf('sam', boardId), SLOW).toEqual(['cloud', 'ellipse', 'rectangle']);
});
