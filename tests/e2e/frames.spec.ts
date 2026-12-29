import { expect, test } from '@playwright/test';
import { drag, openBoard, pickTool, savedBoards } from './utils';

test('draws a frame, names it, drops a note in, moves both and keeps them', async ({ page }) => {
  const savedElements = async () => (await savedBoards(page))[0].elements;
  await openBoard(page);

  await pickTool(page, 'Sticky note');
  await page.mouse.click(1000, 400);
  await page.keyboard.press('Escape');
  await page.mouse.click(1000, 650);

  await pickTool(page, 'Frame');
  await drag(page, [200, 250], [700, 550]);
  await expect(page.getByRole('textbox', { name: 'Frame name' })).toBeFocused();
  await page.keyboard.type('Kick off');
  await page.keyboard.press('Enter');
  await expect(page.locator('.frame-name')).toHaveText('1Kick off');
  await page.mouse.click(1000, 650);

  await drag(page, [1000, 350], [450, 380]);
  await expect.poll(async () => (await savedElements()).map(({ frameId }) => frameId)).toEqual([undefined, expect.any(String)]);
  await page.mouse.click(1000, 650);
  const [frame, note] = await savedElements();
  expect(note.frameId).toBe(frame.id);

  await drag(page, [260, 250], [400, 330]);
  const moved = [frame, note].map(({ id, points }) => ({
    id,
    points: points?.map(([x, y]) => [x + 140, y + 80]),
  }));
  await expect.poll(savedElements).toMatchObject(moved);

  await page.reload();
  await expect(page.locator('.frame-name')).toHaveText('1Kick off');
  expect(await savedElements()).toMatchObject([{ ...moved[0], name: 'Kick off' }, { ...moved[1], frameId: frame.id }]);
});
