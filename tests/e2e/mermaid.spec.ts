import { expect, test } from '@playwright/test';
import { elementCount, openAppMenu, openBoard } from './utils';

const DIAGRAMS = ['Flowchart', 'Architecture', 'Sequence', 'Class', 'State', 'Entity relationship'];

for (const name of DIAGRAMS) {
  test(`puts the ${name} example on the board as shapes whose text fits`, async ({ page }) => {
    await openBoard(page);
    await openAppMenu(page);
    await page.getByTestId('app-menu-file-trigger').click();
    await page.getByTestId('app-menu-import-mermaid').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', { name, exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Insert on board' }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(() => elementCount(page)).toBeGreaterThan(4);
    const overflowing = await page.locator('.board-host-svg foreignObject').evaluateAll((boxes) =>
      boxes
        .filter((box) => box.textContent?.trim())
        .filter((box) => {
          const text = document.createRange();
          text.selectNodeContents(box);
          const { width, height } = box.getBoundingClientRect();
          return text.getBoundingClientRect().width > width + 6 || text.getBoundingClientRect().height > height + 2;
        })
        .map((box) => box.textContent),
    );
    expect(overflowing).toEqual([]);
    expect(await page.locator('.board-host-svg image').count()).toBe(0);
  });
}
