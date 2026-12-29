import { expect, test, type Page } from '@playwright/test';
import { FAKE_ROOM, fakeLiveblocks } from './helpers/liveblocks';
import { MOD, drag, elementCount, pickTool } from './utils';

const AMBER = 2;
// Someone who arrives during a talk follows it without being asked.
const ARRIVAL_MS = 3000;
const pin = (page: Page) => page.getByTestId('comment-pin');

async function openRoom(page: Page) {
  const room = await fakeLiveblocks(page);
  await page.goto(`/?room=${FAKE_ROOM}`);
  await expect(page.getByLabel('Just you').or(page.getByText('Just you')).filter({ visible: true })).toBeVisible();
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
  return room;
}

async function drawFrame(page: Page) {
  await pickTool(page, 'Frame');
  await drag(page, [400, 250], [720, 430]);
  await page.keyboard.press('Enter');
  await expect.poll(() => elementCount(page)).toBe(1);
}

test('Present follows a talk that is running, from every place that offers it', async ({ page }) => {
  const room = await openRoom(page);
  const canvas = await page.locator('.board-host-svg').elementHandle();
  await drawFrame(page);
  await expect(page.getByRole('button', { name: 'Present from here' })).toBeVisible();

  await page.waitForTimeout(ARRIVAL_MS);
  room.addPeer(AMBER, { name: 'Amber Falcon', presenting: { frameId: null, startedAt: Date.now() } });
  await expect(page.getByTestId('follow-card')).toContainText('Amber Falcon is presenting');
  await expect(page.getByRole('button', { name: 'Present from here' })).toHaveCount(0);

  const stop = page.getByRole('button', { name: 'Stop following' });
  const starts = [
    () => page.getByTestId('present-button').click(),
    // The card says the whole name, the frame's bar only the first word.
    () => page.locator('button[aria-label="Follow Amber Falcon"]:not([data-present])').click(),
    async () => {
      await page.keyboard.press(`${MOD}+k`);
      await page.getByRole('option', { name: 'Follow Amber Falcon' }).click();
    },
  ];
  for (const start of starts) {
    await start();
    await expect(stop).toBeVisible();
    await expect(page.getByTestId('talk-bar')).toHaveCount(0);
    await expect(page.getByTestId('board-toolbar')).toHaveCount(0);
    await stop.click();
    await expect(page.getByTestId('board-toolbar')).toBeVisible();
    // Following moved the view, so the frame is picked in the list.
    await page.getByRole('complementary', { name: 'Frames' }).getByText('Frame 1').click();
  }

  await page.getByTestId('present-button').click();
  await expect(stop).toBeVisible();
  room.addPeer(AMBER, { name: 'Amber Falcon', presenting: null });
  await expect(page.getByText('Amber Falcon stopped presenting')).toBeVisible();
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
  expect(await canvas!.evaluate((node) => node.isConnected)).toBe(true);
});

test('C shows comments in a talk to someone who keeps them hidden, and they stay hidden after', async ({ page }) => {
  const room = await openRoom(page);
  room.addThread('th_1', 'Ada', 'Bigger?', { x: 500, y: 300, resolved: false });
  await page.reload();
  await expect(page.getByTestId('board-toolbar')).toBeVisible();
  await expect(pin(page)).toHaveCount(1);
  await drawFrame(page);
  await page.keyboard.press('Shift+C');
  await expect(pin(page)).toHaveCount(0);

  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByTestId('talk-bar')).toBeVisible();
  await expect(pin(page)).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(pin(page)).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('talk-bar')).toHaveCount(0);
  await expect(pin(page)).toHaveCount(0);

  await page.waitForTimeout(ARRIVAL_MS);
  room.addPeer(AMBER, { name: 'Amber Falcon', presenting: { frameId: null, startedAt: Date.now() } });
  await page.getByTestId('present-button').click();
  const stop = page.getByRole('button', { name: 'Stop following' });
  await expect(stop).toBeVisible();
  await expect(pin(page)).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(pin(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(stop).toHaveCount(0);
  await expect(pin(page)).toHaveCount(0);
});

test('the offline warning stays in the middle of the board beside the assistant', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const room = await openRoom(page);
  await page.keyboard.press(`${MOD}+j`);
  await expect(page.getByTestId('agent-pane')).toBeInViewport();
  room.setOffline(true);
  const warning = page.getByText(/will sync when reconnected/);
  await expect(warning).toBeVisible({ timeout: 15_000 });
  const getMiddle = async (selector: string) => {
    const { x, width } = (await page.locator(selector).boundingBox())!;
    return x + width / 2;
  };
  await expect
    .poll(async () => Math.abs((await getMiddle('main')) - (await getMiddle('main [role="status"]:has-text("reconnected")'))))
    .toBeLessThan(2);
});

for (const width of [1024, 1200, 1280, 1440]) {
  test(`the toolbar keeps clear of the corners at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const room = await openRoom(page);
    for (const actor of [2, 3, 4, 5]) room.addPeer(actor, { name: `Guest ${actor}` });
    await drawFrame(page);
    const toolbar = (await page.getByTestId('board-toolbar').boundingBox())!;
    for (const id of ['app-menu-button', 'agent-toggle']) {
      const corner = (await page.getByTestId(id).boundingBox())!;
      const isApart =
        corner.x >= toolbar.x + toolbar.width || corner.x + corner.width <= toolbar.x || corner.y >= toolbar.y + toolbar.height;
      expect(isApart).toBe(true);
    }
  });
}
