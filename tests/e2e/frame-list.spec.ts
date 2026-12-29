import { expect, test } from '@playwright/test';
import { MOD, drag, openBoard, pickTool, savedBoards } from './utils';

test('a frame moved by keyboard is announced, undoes in one step and stays after a reload', async ({ page }) => {
  await openBoard(page);
  for (const [index, name] of ['Opening', 'Pricing', 'Thanks'].entries()) {
    await pickTool(page, 'Frame');
    await drag(page, [300 + index * 250, 250], [500 + index * 250, 400]);
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  }
  const rows = page.getByRole('complementary', { name: 'Frames' }).getByRole('listitem');
  await expect(rows).toHaveText(['1Opening', '2Pricing', '3Thanks']);

  await page.getByRole('button', { name: 'Move Thanks' }).focus();
  // The list only hears arrow keys a moment after the press that picks a row up, as when a person holds the key.
  await page.keyboard.press('Space', { delay: 50 });
  await expect(page.getByRole('status')).toHaveText('Thanks, at 3 of 3');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('status')).toHaveText('Thanks, moved to 2 of 3');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('status')).toHaveText('Thanks, moved to 1 of 3');
  await page.keyboard.press('Space');
  await expect(rows).toHaveText(['1Thanks', '2Opening', '3Pricing']);

  await page.keyboard.press(`${MOD}+z`);
  await expect(rows).toHaveText(['1Opening', '2Pricing', '3Thanks']);
  await page.keyboard.press(`${MOD}+Shift+z`);
  await expect(rows).toHaveText(['1Thanks', '2Opening', '3Pricing']);

  const savedOrder = async () =>
    ((await savedBoards(page))[0].elements as { name: string; order: string }[])
      .sort((a, b) => (a.order < b.order ? -1 : 1))
      .map(({ name }) => name);
  await expect.poll(savedOrder).toEqual(['Thanks', 'Opening', 'Pricing']);
  await page.reload();
  await expect(rows).toHaveText(['1Thanks', '2Opening', '3Pricing']);
});
