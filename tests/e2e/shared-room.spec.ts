import { expect, test, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { drag, elementCount, openBoard, pickTool, savedBoards } from './utils';

async function draw(page: Page, shape: string, [x, y]: [number, number]) {
  await pickTool(page, shape);
  await drag(page, [x, y], [x + 100, y + 80]);
}

const savedShapes = async (page: Page) =>
  (await savedBoards(page)).map(({ name, elements }) => [name, ...elements.map(({ shape }) => shape)]).sort();

test('two people draw on one board, and neither’s other boards join in', async ({ page: host, browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(host);
  await room.join(guest);

  await openBoard(guest);
  await draw(guest, 'ellipse', [300, 200]);
  await expect.poll(() => savedShapes(guest)).toEqual([['My Board', 'ellipse']]);
  await openBoard(host);
  await draw(host, 'rectangle', [300, 200]);
  await host.getByTestId('collaborate-button').click();
  await expect(host.getByTestId('live-board-button')).toBeVisible();
  await expect(host).toHaveURL(/\?room=/);

  await guest.goto(host.url());
  await expect.poll(() => elementCount(guest)).toBe(1);
  await draw(guest, 'diamond', [500, 200]);
  await expect.poll(() => elementCount(host)).toBe(2);
  await draw(host, 'triangle', [300, 400]);
  await expect.poll(() => elementCount(guest)).toBe(3);

  await host.getByRole('button', { name: 'My Board' }).click();
  await host.getByRole('button', { name: 'New board' }).click();
  await host.getByRole('textbox', { name: 'Board name' }).fill('Private');
  await host.getByRole('button', { name: 'Create board' }).click();
  await expect(host.getByRole('dialog')).toHaveCount(0);
  await expect(host).not.toHaveURL(/room=/);
  await expect.poll(() => elementCount(host)).toBe(0);
  await draw(host, 'star', [300, 200]);
  await draw(guest, 'hexagon', [500, 400]);

  await expect.poll(() => savedShapes(host)).toEqual([
    ['My Board', 'rectangle', 'diamond', 'triangle'],
    ['Private', 'star'],
  ]);
  await expect.poll(() => savedShapes(guest)).toEqual([
    ['My Board', 'ellipse'],
    ['Shared board', 'rectangle', 'diamond', 'triangle', 'hexagon'],
  ]);
  await expect(host.locator('.element-host > g')).toHaveCount(1);
  await host.getByRole('button', { name: 'Private' }).click();
  await host.getByRole('button', { name: 'My Board', exact: true }).click();
  await expect(host.locator('.element-host > g')).toHaveCount(3);
});

test('someone signed in goes by their account name, or by the nickname they choose for that account', async ({ page: host, browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(host);
  await room.join(guest);
  const signIn = (name: string) =>
    host.route('**/api/auth/get-session', (route) => route.fulfill({ json: { user: { name, email: 'ada@example.com' } } }));
  const seenByGuest = (name: string) => guest.getByTestId('collaboration-status-bar').getByLabel(name, { exact: true });

  await signIn('Ada Lovelace');
  await openBoard(host);
  await host.getByTestId('collaborate-button').click();
  await expect(host).toHaveURL(/\?room=/);
  await guest.goto(host.url());
  await expect(seenByGuest('Ada Lovelace')).toBeVisible();

  await host.getByTestId('live-board-button').click();
  await host.getByTestId('collaboration-nickname-button').click();
  await host.getByRole('textbox', { name: 'Nickname' }).fill('Countess');
  await host.getByRole('button', { name: 'Save' }).click();
  await expect(seenByGuest('Countess')).toBeVisible();
  await host.reload();
  await expect(seenByGuest('Countess')).toBeVisible();

  await signIn('Grace Hopper');
  await host.reload();
  await expect(seenByGuest('Grace Hopper')).toBeVisible();
});
