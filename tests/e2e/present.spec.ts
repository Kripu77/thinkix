import { expect, test, type Page } from '@playwright/test';
import { MOD, drag, elementCount, openBoard, pickTool } from './utils';

const getView = (page: Page) =>
  page.evaluate(() => {
    const { a, e, f } = document.querySelector<SVGSVGElement>('.board-host-svg')!.getScreenCTM()!;
    return { zoom: Number(a.toFixed(2)), x: Math.round(e), y: Math.round(f) };
  });

// Plait leaves the scroll alone when it is less than a pixel off.
const expectView = (page: Page, view: Awaited<ReturnType<typeof getView>>) =>
  expect
    .poll(async () => {
      const { zoom, x, y } = await getView(page);
      return Math.max(Math.abs(zoom - view.zoom) * 100, Math.abs(x - view.x), Math.abs(y - view.y));
    })
    .toBeLessThanOrEqual(1);

async function drawTwoFrames(page: Page) {
  await openBoard(page);
  for (const x of [300, 700]) {
    await pickTool(page, 'Frame');
    await drag(page, [x, 250], [x + 320, 430]);
    await page.keyboard.press('Enter');
  }
}

test('a talk starts at the selected frame, changes nothing on the board and ends where it started', async ({ page }) => {
  await drawTwoFrames(page);
  await expect(page.locator('.frame-name [data-selected]')).toHaveText('2Frame 2');
  const before = await getView(page);
  const bar = page.getByTestId('talk-bar');

  await page.keyboard.press(`${MOD}+Enter`);
  await expect(bar).toContainText('2 / 2');
  await page.keyboard.press('Delete');
  await page.keyboard.press('ArrowRight');
  await expect(bar).toContainText('Whole board');
  await page.mouse.click(100, 300);
  await expect(bar).toContainText('2 / 2');
  await expect.poll(async () => (await getView(page)).zoom).toBeGreaterThan(2);

  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await expectView(page, before);
  expect(await elementCount(page)).toBe(2);
});

test('a tab closed during a talk opens again on the view from before it', async ({ page }) => {
  await drawTwoFrames(page);
  await page.mouse.wheel(60, 40);
  await expect.poll(async () => (await getView(page)).x).not.toBe(640);
  const before = await getView(page);

  await page.keyboard.press(`${MOD}+Enter`);
  await expect.poll(async () => (await getView(page)).zoom).toBeGreaterThan(2);
  await page.reload();
  await expect(page.getByTestId('present-button')).toBeVisible();
  await expectView(page, before);
});
