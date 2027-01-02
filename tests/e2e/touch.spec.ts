import { expect, test, type Page } from '@playwright/test';
import { drag, elementCount, getView, openBoard, pickTool, savedBoards } from './utils';

test.use({ hasTouch: true });

type Spot = [number, number];

async function touchBoard(page: Page) {
  const devtools = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', spots: Spot[]) =>
    devtools.send('Input.dispatchTouchEvent', { type, touchPoints: spots.map(([x, y], id) => ({ x, y, id })) });
  return async (...stages: Spot[][]) => {
    for (const [index, spots] of stages.entries()) {
      await send(spots.length > (stages[index - 1]?.length ?? 0) ? 'touchStart' : 'touchMove', spots);
      await page.waitForTimeout(20);
    }
    await send('touchEnd', []);
  };
}

const glide = ([x, y]: Spot, [toX, toY]: Spot): Spot[][] =>
  Array.from({ length: 9 }, (_, step) => [[x + ((toX - x) * step) / 8, y + ((toY - y) * step) / 8]]);

const shapePoints = async (page: Page) => (await savedBoards(page)).flatMap(({ elements }) => elements)[0]?.points;

for (const tool of ['Freehand', 'Text', 'Mind map']) {
  test(`a pinch with the ${tool} tool zooms and leaves nothing on the board`, async ({ page }) => {
    await openBoard(page);
    const touch = await touchBoard(page);
    await pickTool(page, tool);

    await touch([[600, 300]], [[600, 300], [660, 300]], [[590, 300], [670, 300]], [[560, 300], [700, 300]]);
    await expect.poll(async () => (await getView(page)).zoom).toBeGreaterThan(1.5);
    await expect(page.locator('.element-host > *')).toHaveCount(0);
    expect(await elementCount(page)).toBe(0);
  });
}

test('a finger drags a shape by its outline, picks it from beside the line and resizes it from beside a corner', async ({ page }) => {
  await openBoard(page);
  const touch = await touchBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  await page.mouse.click(300, 550);
  await expect.poll(() => shapePoints(page)).toBeDefined();
  const [[left, top], [right, bottom]] = (await shapePoints(page))!;

  await touch(...glide([600, 400], [660, 470]));
  await expect.poll(() => shapePoints(page)).toEqual([[left + 60, top + 70], [right + 60, bottom + 70]]);
  await touch([[660, 480]]);
  await expect(page.locator('.board-active-svg .resize-handle')).toHaveCount(4);
  await touch(...glide([772, 482], [812, 522]));
  await expect.poll(() => shapePoints(page)).toEqual([[left + 60, top + 70], [right + 100, bottom + 110]]);
});

test('a tap picks a shape while the name of a frame is being typed', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 480], [420, 560]);
  await page.mouse.click(900, 600);
  await pickTool(page, 'Frame');
  await drag(page, [500, 250], [820, 430]);
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('INPUT');

  await page.touchscreen.tap(360, 560);
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
});
