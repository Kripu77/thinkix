import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { MOD, elementCount, openBoard, savedBoards } from './utils';

const DRAWING = readFileSync('packages/excalidraw-to-thinkix/tests/drawings/arrows.excalidraw', 'utf8');
const ITEMS = 19;

test('drops an Excalidraw drawing where the pointer is, undoes it in one step and keeps it', async ({ page }) => {
  await openBoard(page);
  await page.evaluate((contents) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([contents], 'arrows.excalidraw'));
    const place = { clientX: 640, clientY: 400 };
    document.elementFromPoint(640, 400)!.dispatchEvent(new DragEvent('drop', { ...place, dataTransfer, bubbles: true, cancelable: true }));
  }, DRAWING);
  await expect.poll(() => elementCount(page)).toBe(ITEMS);
  await expect(page.getByText('4 arrowheads are now plain ones')).toBeVisible();
  await expect(page.locator('[data-handdrawn="true"]')).toBeVisible();

  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(page)).toBe(0);
  await page.keyboard.press(`${MOD}+Shift+z`);
  await expect.poll(async () => (await savedBoards(page))[0]?.elements.length).toBe(ITEMS);

  await page.reload();
  await expect.poll(() => elementCount(page)).toBe(ITEMS);
  await expect(page.locator('.board-host-svg foreignObject', { hasText: 'by card' })).toBeVisible();
});
