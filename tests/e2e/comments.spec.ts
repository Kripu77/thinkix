import { expect, test, type Page } from '@playwright/test';
import { FAKE_ROOM, fakeLiveblocks } from './helpers/liveblocks';
import { MOD, drag, openBoard, pickTool } from './utils';

const pin = (page: Page) => page.getByTestId('comment-pin');
const panel = (page: Page) => page.getByRole('complementary', { name: 'Comments' });
const newComment = (page: Page) => page.getByRole('textbox', { name: 'Add a comment' });
const reply = (page: Page) => page.getByRole('textbox', { name: 'Reply' });
const barButton = (page: Page) => page.getByRole('button', { name: /^Comments/ });

async function openRoom(page: Page) {
  await page.goto(`/?room=${FAKE_ROOM}`);
  await expect(page.getByTestId('collaboration-status-text').or(page.getByLabel('Just you')).filter({ visible: true })).toBeVisible();
  await expect(page.locator('[data-board="true"]')).toBeVisible();
}

async function getCorner(page: Page) {
  const box = (await pin(page).boundingBox())!;
  return [Math.round(box.x), Math.round(box.y + box.height)];
}

test('a comment on a shape follows it, outlives it, and can be answered, resolved, reopened and deleted', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await openRoom(page);
  await pickTool(page, 'rectangle');
  await drag(page, [500, 300], [700, 420]);
  await page.getByRole('button', { name: 'Comment on the selection' }).click();
  await expect(newComment(page)).toBeFocused();
  await newComment(page).fill('Before payment?');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(newComment(page)).toHaveValue('Before payment?');
  await newComment(page).press('Enter');

  await expect(panel(page)).toHaveCount(0);
  await expect(reply(page)).toBeFocused();
  await reply(page).fill('Yes, moving it');
  await reply(page).press('Enter');
  await expect(page.getByRole('listitem').filter({ hasText: 'Yes, moving it' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pin(page)).toBeFocused();

  await page.mouse.click(300, 650);
  await pin(page).click({ position: { x: 1, y: 31 } });
  await expect(reply(page)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Comment on the selection' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  const [x, y] = await getCorner(page);
  expect(Math.hypot(x - 700, y - 300)).toBeLessThan(4);
  await page.mouse.click(600, 300);
  await drag(page, [600, 350], [700, 500]);
  await expect.poll(() => getCorner(page)).toEqual([x + 100, y + 150]);
  const { metadata } = room.threads[0];
  const start = { ...metadata };
  await expect.poll(() => metadata).not.toEqual(start);
  await page.keyboard.press('Backspace');
  await expect(page.locator('[data-element-count="0"]')).toBeVisible();
  await page.reload();
  await expect(pin(page)).toBeVisible();
  expect(room.threads[0].metadata).toEqual(metadata);

  await pin(page).click();
  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await expect(pin(page)).toHaveCount(0);
  await barButton(page).click();
  await panel(page).getByRole('radio', { name: 'Resolved' }).click();
  await panel(page).getByRole('button', { name: /Before payment/ }).click();
  await page.getByRole('button', { name: 'Reopen' }).click();
  await panel(page).getByRole('radio', { name: 'Open', exact: true }).click();
  await panel(page).getByRole('button', { name: /Before payment/ }).click();

  for (const text of ['Yes, moving it', 'Before payment?']) {
    const comment = page.getByRole('listitem').filter({ hasText: text, has: page.getByRole('button', { name: 'Comment options' }) });
    await comment.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(comment).toHaveCount(0);
  }
  await expect(panel(page)).toContainText('Click the board to add a comment.');
  await page.mouse.click(400, 600);
  await expect(newComment(page)).toBeFocused();
});

test('only a still click on the board drops a pin, and picking a tool ends commenting', async ({ page }) => {
  await fakeLiveblocks(page);
  await openRoom(page);
  await barButton(page).click();
  await expect(panel(page)).toBeVisible();

  await page.keyboard.down('Space');
  await drag(page, [400, 400], [500, 500]);
  await page.mouse.click(400, 400);
  await page.keyboard.up('Space');
  await drag(page, [400, 400], [500, 500]);
  await page.keyboard.press('h');
  await page.mouse.click(400, 400);
  await expect(panel(page)).toBeVisible();
  await expect(pin(page)).toHaveCount(0);

  await page.keyboard.press('c');
  await page.mouse.click(400, 400);
  await expect(newComment(page)).toBeFocused();
  // A click counts as outside only once the box has finished opening.
  await page.getByRole('dialog').evaluate((box) => Promise.all(box.getAnimations().map(({ finished }) => finished)));
  await page.mouse.click(300, 600);
  await expect(pin(page)).toHaveCount(0);

  await page.keyboard.press('r');
  await expect(panel(page)).toHaveCount(0);
  await drag(page, [400, 400], [500, 500]);
  await expect(page.locator('[data-element-count="1"]')).toBeVisible();
});

test('a busy board shows every comment after a failed page, and groups pins that are close', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  for (let index = 0; index < 58; index++) room.addThread(`th_${index}`, 'Brave Otter', `Note ${index}.`, { x: 0, y: 0 });
  room.addThread('th_left', 'Brave Otter', 'Left one', { x: 100, y: 100 });
  room.addThread('th_right', 'Brave Otter', 'Right one', { x: 120, y: 100 });
  room.addThread('th_far', 'Brave Otter', 'Far one', { x: 6000, y: 100 });
  room.isNextPageFailing = true;
  await openRoom(page);
  await expect(page.getByRole('button', { name: '2 comments' })).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press('c');
  await expect(panel(page).getByRole('listitem')).toHaveCount(61);

  await panel(page).getByRole('button', { name: /Right one/ }).click();
  await expect(reply(page)).toBeFocused();
  const [list, thread] = [await panel(page).boundingBox(), await page.getByRole('dialog').boundingBox()];
  expect(thread!.x + thread!.width).toBeLessThanOrEqual(list!.x);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '2 comments' }).click();
  await expect(pin(page)).toHaveCount(3);
  await expect(pin(page).first()).toBeInViewport();
  await page.getByRole('button', { name: 'Zoom out' }).click({ clickCount: 10 });
  const group = page.getByRole('button', { name: '58 comments' });
  await group.click();
  await expect(panel(page)).toBeVisible();
  await group.click();
  await expect(page.locator('.pointer-board-comment')).toBeVisible();

  await panel(page).getByRole('button', { name: /Far one/ }).click();
  await expect(page.getByRole('button', { name: 'Comment from Brave Otter', expanded: true })).toBeInViewport({ ratio: 1 });
});

test('new comments show a dot until they are seen, and Shift+C keeps the pins hidden', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  room.addThread('th_1', 'Brave Otter', 'Look here', { x: 0, y: 0 });
  room.addThread('th_2', 'anon_visitor', 'My own', { x: 300, y: 0 });
  await openRoom(page);
  const unread = page.getByRole('button', { name: 'Comments, some unread' });
  await expect(unread).toBeVisible();
  await expect(pin(page)).toHaveCount(2);
  await pin(page).first().click();
  await expect(reply(page)).toBeFocused();
  await reply(page).fill('half written');
  await page.keyboard.press('Escape');
  await expect(pin(page).first()).toBeFocused();
  await expect(unread).toHaveCount(0);

  await page.keyboard.press('Shift+C');
  await expect(pin(page)).toHaveCount(0);
  await page.keyboard.press('Shift+C');
  await pin(page).first().click();
  await expect(reply(page)).toHaveValue('half written');
  await page.keyboard.press('Escape');
  await expect(pin(page).first()).toBeFocused();

  await page.keyboard.press('Shift+C');
  await page.reload();
  await expect(barButton(page)).toBeVisible();
  await expect(unread).toHaveCount(0);
  await expect(pin(page)).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(pin(page)).toHaveCount(2);
});

test('words that cannot be sent are kept', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  room.addThread('th_1', 'Brave Otter', 'What next?', { x: 0, y: 0 });
  await openRoom(page);
  await page.keyboard.press('c');
  await page.mouse.click(400, 400);
  await newComment(page).fill('Keep me');
  room.setOffline(true);
  await expect(page.getByText('You’re offline.')).toBeVisible();
  await newComment(page).press('Enter');
  await expect(newComment(page)).toHaveValue('Keep me');

  room.setOffline(false);
  room.isRefusing = true;
  await expect(page.getByText('You’re offline.')).toHaveCount(0, { timeout: 15_000 });
  await newComment(page).press('Enter');
  await expect(page.getByText('Your comment wasn’t sent')).toBeVisible();
  await expect(newComment(page)).toHaveValue('Keep me');
  expect(room.threads).toHaveLength(1);

  await page.getByRole('button', { name: 'Comment from Brave Otter' }).click();
  await reply(page).fill('My answer');
  room.removeThread('th_1');
  await expect(page.getByRole('listitem').filter({ hasText: 'That comment was deleted' })).toContainText('My answer');
});

test('a private board offers to share first, and C closes the list again', async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press('c');
  await expect(panel(page).getByRole('button', { name: 'Share this board' })).toBeVisible();
  await page.mouse.click(400, 500);
  await expect(newComment(page)).toHaveCount(0);
  await page.keyboard.press('c');

  await page.setViewportSize({ width: 800, height: 700 });
  await pickTool(page, 'Mind map');
  await page.mouse.click(400, 400);
  await pickTool(page, 'Select');
  await page.keyboard.press(`${MOD}+a`);
  await page.getByRole('button', { name: 'Comment on the selection' }).click();
  await expect(panel(page).getByRole('button', { name: 'Share this board' })).toBeVisible();
  await page.keyboard.press('c');
  await expect(panel(page)).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('a comment can be placed and read by touch, and the list gives way to it', async ({ page }) => {
    await fakeLiveblocks(page);
    await openRoom(page);
    await barButton(page).tap();
    await expect(panel(page)).toBeVisible();
    await page.touchscreen.tap(200, 350);
    await expect(panel(page)).toBeHidden();
    await newComment(page).fill('From my phone');
    await page.getByRole('dialog').getByRole('button', { name: 'Send' }).tap();
    await expect(reply(page)).toBeVisible();
    await page.touchscreen.tap(20, 300);
    // One finger cannot reach the list again before the closing comment has faded out.
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await barButton(page).tap();
    await panel(page).getByRole('button', { name: /From my phone/ }).tap();
    await expect(reply(page)).toBeInViewport({ ratio: 1 });
    await expect(panel(page)).toBeHidden();
    await page.touchscreen.tap(20, 200);
    await expect(panel(page)).toBeVisible();
    await expect(newComment(page)).toHaveCount(0);
  });
});
