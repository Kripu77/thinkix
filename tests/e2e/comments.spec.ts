import { expect, test, type Locator, type Page } from '@playwright/test';
import { fakeLiveblocks, openRoom, texts } from './helpers/liveblocks';
import { MOD, coverWithKeyboard, drag, openBoard, pickTool } from './utils';

const pin = (page: Page) => page.getByTestId('comment-pin');
const panel = (page: Page) => page.getByRole('complementary', { name: 'Comments' });
const newComment = (page: Page) => page.getByRole('textbox', { name: 'Add a comment' });
const reply = (page: Page) => page.getByRole('textbox', { name: 'Reply' });
const barButton = (page: Page) => page.getByRole('button', { name: /^Comments/ });

async function addComment(page: Page, [x, y]: [number, number], text: string) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('c');
  await page.mouse.click(x, y);
  await newComment(page).fill(text);
  await newComment(page).press('Enter');
  await expect(reply(page)).toBeFocused();
}

async function shareWithComments(page: Page) {
  await page.getByTestId('collaborate-button').click();
  await page.getByRole('button', { name: 'Share and copy link' }).click();
}

function waitingComments(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ place?: { x: number; y: number } }[]>((resolve, reject) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction('comments').objectStore('comments').getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result);
          };
        };
      }),
  );
}

const waitingCount = async (page: Page) => (await waitingComments(page)).length;
const savedPlace = async (page: Page) => (await waitingComments(page))[0].place;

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
  await panel(page).getByRole('radio', { name: 'Resolved 1' }).click();
  await panel(page).getByRole('button', { name: /Before payment/ }).click();
  await page.getByRole('button', { name: 'Reopen' }).click();
  await panel(page).getByRole('radio', { name: 'Open 1' }).click();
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
  const unread = page.getByRole('button', { name: 'Comments, 2 open, some unread' });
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

test('an answer to a comment someone deletes meanwhile is handed back, once', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  room.addThread('th_1', 'Brave Otter', 'What next?', { x: 0, y: 0 });
  await openRoom(page);
  await page.getByRole('button', { name: 'Comment from Brave Otter' }).click();
  await reply(page).fill('Half an answer');
  room.removeThread('th_1');
  const notice = page.getByRole('listitem').filter({ hasText: 'That comment was deleted' });
  await expect(notice).toContainText('Half an answer');

  room.addThread('th_2', 'Brave Otter', 'And this?', { x: 0, y: 0 });
  await page.reload();
  await page.getByRole('button', { name: 'Comment from Brave Otter' }).click();
  await expect(reply(page)).toBeFocused();
  room.setOffline(true);
  await expect(page.getByText('Not connected.')).toBeVisible();
  await reply(page).fill('A whole answer');
  await reply(page).press('Enter');
  await expect(page.getByText('Not sent yet')).toBeVisible();
  room.threads.length = 0;
  room.setOffline(false);
  await expect(notice).toContainText('A whole answer', { timeout: 15_000 });
  await expect.poll(() => waitingCount(page)).toBe(0);
});

test('comments written offline survive a reload, and are sent once when the room is back', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  room.addThread('th_1', 'Brave Otter', 'What next?', { x: 0, y: 0 });
  await openRoom(page);
  await pickTool(page, 'rectangle');
  await drag(page, [900, 500], [1000, 600]);
  await pin(page).click();
  room.setOffline(true);
  await expect(page.getByText('Not connected.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resolve', exact: true })).toBeDisabled();
  await reply(page).fill('Ship it');
  await reply(page).press('Enter');
  await expect(page.getByText('Not sent yet')).toBeVisible();
  await page.keyboard.press('Escape');
  await addComment(page, [400, 400], 'Written on a train');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Comment from/ })).toHaveCount(1);
  expect(room.threads.map(texts)).toEqual([['What next?']]);

  room.isRefusing = true;
  room.setOffline(false);
  await expect(page.getByRole('button', { name: /^Comment from/ })).toHaveCount(2, { timeout: 15_000 });
  await expect.poll(() => waitingCount(page)).toBe(2);
  room.isRefusing = false;
  await page.reload();
  await expect.poll(() => room.threads.map(texts)).toEqual([['What next?', 'Ship it'], ['Written on a train']]);
  await expect.poll(() => waitingCount(page)).toBe(0);
  await expect(page.getByRole('button', { name: /^Comment from/ })).toHaveCount(2);

  await page.getByRole('button', { name: /^Comment from/ }).last().click();
  await page.getByRole('button', { name: 'Comment options' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('textbox', { name: 'Edit comment' }).fill('Written on a slow train');
  room.isRefusing = true;
  await page.keyboard.press('Enter');
  await expect(page.getByText('Your change wasn’t saved')).toBeVisible();
  room.isRefusing = false;
  await page.getByRole('textbox', { name: 'Edit comment' }).press('Enter');
  await expect(page.getByRole('textbox', { name: 'Edit comment' })).toHaveCount(0);
  await expect.poll(() => room.threads.map(texts)[1]).toEqual(['Written on a slow train']);
});

test('a private board has comments of its own, which go when it is deleted', async ({ page }) => {
  await openBoard(page);
  await addComment(page, [400, 400], 'Note to self');
  await reply(page).fill('Second thought');
  await reply(page).press('Enter');
  await expect(page.getByText('Not sent yet')).toHaveCount(0);
  const first = page.getByRole('listitem').filter({ hasText: 'Note to self' });
  await first.getByRole('button', { name: 'Comment options' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(first).toHaveCount(0);
  await expect.poll(() => waitingCount(page)).toBe(1);
  await page.reload();
  await pin(page).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Second thought' })).toBeVisible();
  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await expect(pin(page)).toHaveCount(0);
  await expect(barButton(page)).toHaveAccessibleName('Comments');

  await page.getByRole('button', { name: 'My Board' }).click();
  await page.getByRole('button', { name: 'New board' }).click();
  await page.getByRole('textbox', { name: 'Board name' }).fill('Other');
  await page.getByRole('button', { name: 'Create board' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('c');
  await panel(page).getByRole('radio', { name: 'Resolved' }).click();
  await expect(panel(page)).toContainText('No resolved comments.');
  expect(await waitingCount(page)).toBe(1);
  await page.getByRole('button', { name: 'Other' }).click();
  await page.getByRole('button', { name: 'Delete My Board' }).click();
  await page.getByRole('button', { name: 'Delete board' }).click();
  await expect.poll(() => waitingCount(page)).toBe(0);
});

test('a private comment follows its mind map and stays put once that is deleted', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await openBoard(page);
  await pickTool(page, 'Mind map');
  await page.mouse.click(400, 400);
  await pickTool(page, 'Select');
  await page.keyboard.press(`${MOD}+a`);
  await page.getByRole('button', { name: 'Comment on the selection' }).click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Comment on the selection' }).click();
  await newComment(page).fill('Too wide');
  await newComment(page).press('Enter');
  await expect(reply(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const place = await savedPlace(page);
  const [x, y] = await getCorner(page);
  await page.mouse.click(200, 600);
  await drag(page, [400, 400], [300, 500]);
  await expect.poll(() => getCorner(page)).not.toEqual([x, y]);
  const moved = await getCorner(page);
  await expect.poll(() => savedPlace(page)).not.toEqual(place);
  await page.keyboard.press(`${MOD}+a`);
  await page.keyboard.press('Backspace');
  await expect(page.locator('[data-element-count="0"]')).toBeVisible();
  await expect.poll(() => getCorner(page)).toEqual(moved);
});

test('sharing takes the comments along once, even with two tabs and answers that get lost', async ({ context, page }) => {
  const room = await fakeLiveblocks(context);
  await openBoard(page);
  const startedAt = Date.now();
  await addComment(page, [400, 300], 'First');
  for (const text of ['Second', 'Third']) {
    await reply(page).fill(text);
    await reply(page).press('Enter');
    await expect(page.getByRole('listitem').filter({ hasText: text })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await addComment(page, [700, 500], 'Fourth');
  await page.keyboard.press('Escape');
  const writtenBy = Date.now();

  room.isLosingAnswers = true;
  await page.getByTestId('collaborate-button').click();
  await expect(page.getByRole('dialog')).toContainText('its 4 comments');
  await page.getByRole('button', { name: 'Share and copy link' }).click();
  await expect.poll(() => room.threads.length).toBe(1);
  expect(await waitingCount(page)).toBe(4);
  const other = await context.newPage();
  room.isLosingAnswers = false;
  await Promise.all([other.goto(page.url()), page.reload()]);

  await expect.poll(() => waitingCount(page)).toBe(0);
  expect(room.threads.map(texts).sort()).toEqual([['First', 'Second', 'Third'], ['Fourth']]);
  expect(room.threads.map(({ resolved }) => resolved).sort()).toEqual([false, true]);
  const times = room.threads.flatMap(({ comments }) => comments.map(({ metadata }) => Number(metadata.writtenAt)));
  expect(Math.min(...times)).toBeGreaterThanOrEqual(startedAt);
  expect(Math.max(...times)).toBeLessThanOrEqual(writtenBy);
  await expect(pin(other)).toHaveCount(1);
});

test('a board shared again after a failed try brings its comments to the new room', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await openBoard(page);
  await addComment(page, [400, 300], 'Do not lose me');
  await page.keyboard.press('Escape');
  room.isLosingAnswers = true;
  await shareWithComments(page);
  await expect.poll(() => room.threads.length).toBe(1);
  await page.getByTestId('live-board-button').click();
  await page.getByTestId('collaboration-leave-button').click();
  await expect(page.getByTestId('collaborate-button')).toBeVisible();
  await expect(pin(page)).toHaveCount(1);

  room.isLosingAnswers = false;
  room.threads.length = 0;
  await shareWithComments(page);
  await expect.poll(() => room.threads.map(texts)).toEqual([['Do not lose me']]);
  await expect.poll(() => waitingCount(page)).toBe(0);
});

test('a board whose comments cannot be read is not shared', async ({ page }) => {
  await openBoard(page);
  await addComment(page, [400, 300], 'Just for me');
  await page.addInitScript(() => {
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (stores, ...options) {
      if (!('canRead' in window) && String(stores) === 'comments') throw new DOMException('Broken', 'UnknownError');
      return transaction.call(this, stores, ...options);
    };
  });
  await page.reload();
  const share = page.getByTestId('collaborate-button');
  await share.click();
  await expect(page.getByText('This board isn’t shared')).toBeVisible();
  await expect(page).not.toHaveURL(/room=/);

  await page.evaluate(() => Object.assign(window, { canRead: true }));
  await share.click();
  await expect(page.getByRole('dialog')).toContainText('read its comment');
});

test('what is written after sharing stops stays out of the old room until the board is shared again', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await openBoard(page);
  await addComment(page, [400, 300], 'For everyone');
  await page.keyboard.press('Escape');
  room.isLosingAnswers = true;
  await shareWithComments(page);
  await expect.poll(() => room.threads.map(texts)).toEqual([['For everyone']]);
  const oldRoom = page.url();
  await page.getByTestId('live-board-button').click();
  await page.getByTestId('collaboration-leave-button').click();
  await pin(page).click();
  await reply(page).fill('Between us');
  await reply(page).press('Enter');
  await expect(page.getByRole('listitem').filter({ hasText: 'Between us' })).toBeVisible();

  room.isLosingAnswers = false;
  await page.goto(oldRoom);
  await pin(page).click();
  await reply(page).fill('Back again');
  await reply(page).press('Enter');
  await expect.poll(() => room.threads.map(texts)).toEqual([['For everyone', 'Back again']]);

  await page.keyboard.press('Escape');
  await page.getByTestId('live-board-button').click();
  await page.getByTestId('collaboration-leave-button').click();
  await shareWithComments(page);
  await expect.poll(() => room.threads.map(texts)).toEqual([['For everyone', 'Back again'], ['For everyone', 'Between us']]);
});

test('an answer still arrives when the comment it was under is deleted before the room confirmed it', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await openRoom(page);
  await pickTool(page, 'rectangle');
  await drag(page, [900, 500], [1000, 600]);
  room.isLosingAnswers = true;
  await addComment(page, [400, 300], 'Question');
  await expect.poll(() => room.threads.length).toBe(1);
  room.setOffline(true);
  await reply(page).fill('Answer');
  await reply(page).press('Enter');
  const question = page.getByRole('listitem').filter({ hasText: 'Question' });
  await question.getByRole('button', { name: 'Comment options' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect.poll(() => waitingCount(page)).toBe(1);
  room.isLosingAnswers = false;
  room.setOffline(false);
  await expect.poll(() => room.threads.map(texts), { timeout: 15_000 }).toEqual([['Question', 'Answer']]);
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
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await barButton(page).tap();
    await panel(page).getByRole('button', { name: /From my phone/ }).tap();
    await expect(reply(page)).toBeInViewport({ ratio: 1 });
    await expect(panel(page)).toBeHidden();
    await page.touchscreen.tap(20, 200);
    await expect(panel(page)).toBeVisible();
    await expect(newComment(page)).toHaveCount(0);
  });

  test('a comment low on the screen is written and answered above the keyboard', async ({ page }) => {
    await openBoard(page);
    await barButton(page).tap();
    await page.touchscreen.tap(200, 600);
    await expect(newComment(page)).toBeVisible();
    await coverWithKeyboard(page, 336);
    const isClear = async (box: Locator) => {
      const [{ y, height }, place] = await Promise.all([box, pin(page)].map(async (part) => (await part.boundingBox())!));
      return y + height <= 844 - 336 && place.y + place.height < y;
    };
    await expect.poll(() => isClear(newComment(page))).toBe(true);
    await newComment(page).fill('Low down');
    await page.getByRole('dialog').getByRole('button', { name: 'Send' }).tap();
    await reply(page).tap();
    await coverWithKeyboard(page, 336);
    await expect.poll(() => isClear(reply(page))).toBe(true);
  });
});
