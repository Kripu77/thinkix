import { expect, test, type Page } from '@playwright/test';
import { elementCount, openAppMenu, openBoard } from './utils';

const DIAGRAMS = ['Flowchart', 'Architecture', 'Sequence', 'Class', 'State', 'Entity relationship'];

async function openMermaid(page: Page) {
  await openBoard(page);
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByTestId('app-menu-import-mermaid').click();
  return page.getByRole('dialog');
}

for (const name of DIAGRAMS) {
  test(`puts the ${name} example on the board as shapes whose text fits`, async ({ page }) => {
    const dialog = await openMermaid(page);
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
    expect(await page.locator('.board-host-svg img').count()).toBe(0);
  });
}

for (const type of ['block-beta', 'block']) {
  test(`puts a ${type} diagram on the board as a picture`, async ({ page }) => {
    const dialog = await openMermaid(page);
    await dialog.getByRole('textbox', { name: 'Mermaid' }).fill(`${type}\n  columns 2\n  a b`);
    await dialog.getByRole('button', { name: 'Insert on board' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.board-host-svg img')).toHaveCount(1);
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the menu shows one list at a time, and a diagram goes in while the keyboard is open', async ({ page }) => {
    await openBoard(page);
    await page.getByTestId('app-menu-button').tap();
    await expect(page.getByTestId('app-menu-clear-board')).toHaveCount(0);
    await page.getByTestId('app-menu-file-trigger').tap();
    await expect(page.getByRole('menuitem', { name: 'Templates' })).toBeHidden();
    await expect(page.getByTestId('app-menu-clear-board')).toBeVisible();
    await page.getByTestId('app-menu-import-mermaid').tap();

    const sheet = page.getByRole('dialog');
    const source = sheet.getByRole('textbox', { name: 'Mermaid' });
    await source.tap();
    await source.fill('flowchart LR\n  a[One] --> b[Two]');
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { get: () => 500 });
      visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => {
      const { y, height } = (await sheet.boundingBox())!;
      return y + height;
    }).toBe(500);
    await expect(source).toBeFocused();
    await sheet.getByRole('button', { name: 'Insert on board' }).tap();
    await expect(sheet).toBeHidden();
    await expect.poll(() => elementCount(page)).toBe(3);
  });
});
