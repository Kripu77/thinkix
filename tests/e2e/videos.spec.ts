import { expect, test, type Locator, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { MOD, drag, drawFrames, openAppMenu, openBoard, pickTool } from './utils';

const URL = 'https://youtu.be/YE7VzlLtp-4';
const PLAYER_PAGE = '<body>Playing<script>onclick = () => { document.title = "clicked" }</script></body>';

const player = (page: Page) => page.getByRole('region', { name: 'Video player' });
const picture = (page: Page) => page.locator('[data-board="true"] [data-video]');
const playButton = (page: Page) => page.locator('[data-board="true"] [data-play]');

async function stubYouTube(page: Page): Promise<string[]> {
  const loads: string[] = [];
  await page.route('https://www.youtube-nocookie.com/**', (route) => {
    loads.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: PLAYER_PAGE });
  });
  await page.route('**/api/link-preview', (route) => route.fulfill({ json: { title: 'Big Buck Bunny' } }));
  await page.route('**/api/video-picture/**', (route) => route.fulfill({ status: 404 }));
  return loads;
}

const paste = (page: Page, text: string) =>
  page.evaluate((pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', pasted);
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);

async function addVideoNode(page: Page) {
  await pickTool(page, 'Mind map');
  await page.mouse.click(500, 450);
  await page.getByText('Core Idea').click();
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
  await paste(page, URL);
  await expect(picture(page)).toBeVisible();
}

async function expectOnPicture(page: Page) {
  const getGap = async (from: Locator, to: Locator) => {
    const [one, other] = [await from.boundingBox(), await to.boundingBox()];
    if (!one || !other) return Infinity;
    return Math.max(...(['x', 'y', 'width', 'height'] as const).map((side) => Math.abs(one[side] - other[side])));
  };
  await expect.poll(() => getGap(player(page), picture(page))).toBeLessThan(2);
}

test('nothing leaves the site before play, and one player follows its node through everything', async ({ page, baseURL }) => {
  const loads = await stubYouTube(page);
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL!) && !/^(data|blob):/.test(url)) outside.push(url);
  });
  await openBoard(page);
  await addVideoNode(page);
  expect(outside).toEqual([]);

  await playButton(page).click();
  await expect(player(page)).toBeVisible();
  await expect(player(page).locator('iframe')).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  await expectOnPicture(page);
  await page.mouse.move(1000, 600);
  await page.mouse.wheel(40, -60);
  await expectOnPicture(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expectOnPicture(page);
  await openAppMenu(page);
  await page.getByTestId('app-menu-theme-trigger').click();
  await page.getByTestId('app-menu-theme-dark').click();
  await page.keyboard.press('Escape');
  await expectOnPicture(page);

  const words = (await page.getByText('Big Buck Bunny').last().boundingBox())!;
  await drag(page, [words.x + 5, words.y + 5], [words.x + 65, words.y + 35]);
  await expectOnPicture(page);

  await page.getByText('Big Buck Bunny').last().click();
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
  const small = (await picture(page).boundingBox())!;
  const [middle, bottomEdge] = [small.x + small.width / 2, small.y + small.height + 46];
  await drag(page, [middle, bottomEdge], [middle, bottomEdge + 30]);
  await expect.poll(async () => Math.round((await picture(page).boundingBox())!.height - small.height)).toBe(30);
  await expectOnPicture(page);

  await page.mouse.move(1000, 600);
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => (await picture(page).boundingBox())!.y).toBeLessThan(0);
  await expect(player(page)).toBeInViewport({ ratio: 1 });
  await player(page).getByRole('button', { name: 'Big Buck Bunny' }).click();
  await expectOnPicture(page);
  expect(loads).toEqual([expect.stringContaining('/embed/YE7VzlLtp-4?autoplay=1&playsinline=1')]);
});

test('the keyboard plays, stops and moves in, and a deleted video or another board stops it for good', async ({ page }) => {
  await stubYouTube(page);
  await openBoard(page);
  await page.mouse.click(700, 400);
  await paste(page, URL);
  await expect(picture(page)).toBeVisible();
  const bar = page.getByTestId('selection-toolbar');

  await page.keyboard.press('Alt+Enter');
  await expect(player(page)).toBeVisible();
  await player(page).frameLocator('iframe').locator('body').click();
  await expect(page.locator('iframe')).not.toBeFocused();
  await page.keyboard.press('Alt+Enter');
  await expect(page.locator('iframe')).toBeFocused();
  await bar.getByRole('button', { name: 'Stop the video' }).click();
  await expect(player(page)).toHaveCount(0);

  await playButton(page).click();
  await expect(player(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(player(page)).toHaveCount(0);
  await expect(bar).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();

  await playButton(page).click();
  await expect(player(page)).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(player(page)).toHaveCount(0);
  await page.keyboard.press(`${MOD}+z`);
  await expect(picture(page)).toBeVisible();
  await expect(player(page)).toHaveCount(0);

  await playButton(page).click();
  await expect(player(page)).toBeVisible();
  await page.getByRole('button', { name: 'My Board' }).click();
  await page.getByRole('button', { name: 'New board' }).click();
  await page.getByRole('button', { name: 'Create board' }).click();
  await expect(page.getByRole('button', { name: 'Board 2' })).toBeVisible();
  await expect(player(page)).toHaveCount(0);
});

test('a talk plays a video inside its frame, and stops it on the next', async ({ page }) => {
  await stubYouTube(page);
  await openBoard(page);
  await drawFrames(page);
  await page.mouse.move(420, 300);
  await paste(page, URL);
  await expect(picture(page)).toBeVisible();
  await page.getByTestId('present-button').click();
  const bar = page.getByTestId('talk-bar');
  await expect(bar).toContainText('/ 2');
  await page.waitForTimeout(1000);
  const position = await bar.textContent();

  await playButton(page).click({ force: true });
  await expect(player(page)).toBeVisible();
  await expect(bar).toHaveText(position!);
  const frame = (await page.getByTestId('surround').boundingBox())!;
  const shown = (await player(page).boundingBox())!;
  expect(shown.x).toBeGreaterThanOrEqual(frame.x - 1);
  expect(shown.x + shown.width).toBeLessThanOrEqual(frame.x + frame.width + 1);

  await player(page).frameLocator('iframe').locator('body').click();
  await expect(page.locator('iframe')).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(player(page)).toHaveCount(0);
  await expect(bar).toBeVisible();
  await playButton(page).click({ force: true });
  await expect(player(page)).toBeVisible();
  await page.keyboard.press(position!.startsWith('1') ? 'ArrowRight' : 'ArrowLeft');
  await expect(player(page)).toHaveCount(0);
  await expect(bar).not.toHaveText(position!);
});

test('someone else’s edit moves the player but never restarts it, and only one person watches', async ({ page, browser }) => {
  const room = createSharedRoom();
  const guest = await (await browser.newContext()).newPage();
  const loads = await stubYouTube(page);
  const guestLoads = await stubYouTube(guest);
  for (const person of [page, guest]) {
    await room.join(person);
    await person.goto('/?room=6f9619ff-8b86-4d01-b42d-00cf4fc964ff');
    await expect(person.getByTestId('live-board-button')).toBeVisible();
  }
  await addVideoNode(page);
  await expect(picture(guest)).toBeVisible();
  await playButton(page).click();
  await expect(player(page)).toBeVisible();
  const before = (await player(page).boundingBox())!;

  const words = (await guest.getByText('Big Buck Bunny').boundingBox())!;
  await drag(guest, [words.x + 5, words.y + 5], [words.x + 85, words.y + 5]);
  await expect.poll(async () => (await player(page).boundingBox())!.x - before.x).toBeGreaterThan(60);
  await expectOnPicture(page);
  expect(loads).toHaveLength(1);
  expect(guestLoads).toEqual([]);

  await guest.getByText('Big Buck Bunny').click();
  await guest.keyboard.press('Delete');
  await expect(player(page)).toHaveCount(0);
  await guest.context().close();
});
