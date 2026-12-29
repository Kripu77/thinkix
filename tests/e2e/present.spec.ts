import { expect, test } from '@playwright/test';
import { MOD, drawFrames, elementCount, expectFitted, expectView, getView, openBoard } from './utils';

test('a talk starts at the selected frame, changes nothing on the board and ends where it started', async ({ page }) => {
  await openBoard(page);
  const [, second] = await drawFrames(page);
  await expect(page.locator('.frame-name [data-selected]')).toHaveText('2Frame 2');
  const before = await getView(page);
  const bar = page.getByTestId('talk-bar');
  const selection = page.locator('.board-active-svg .selection-rectangle');
  await expect(selection).toBeVisible();

  await page.keyboard.press(`${MOD}+Enter`);
  await expect(bar).toContainText('2 / 2');
  await expect(selection).toHaveCount(0);
  await expectFitted(bar, second);
  await page.setViewportSize({ width: 1440, height: 600 });
  await expectFitted(bar, second);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press('Delete');
  await page.keyboard.press('ArrowRight');
  await expect(bar).toContainText('Whole board');
  await page.mouse.click(100, 300);
  await expect(bar).toContainText('2 / 2');
  await expect.poll(async () => (await getView(page)).zoom).toBeGreaterThan(2);

  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();
  await expectView(page, before);
  await expect(selection).toBeVisible();
  expect(await elementCount(page)).toBe(2);
});

test('text that is being typed is finished when a talk starts, and is selected again after it', async ({ page }) => {
  await openBoard(page);
  await drawFrames(page);
  await page.mouse.dblclick(400, 340);
  const typing = page.locator('[data-board="true"] [contenteditable="true"]');
  await expect(typing).not.toHaveCount(0);
  await page.keyboard.type('Hello');

  await page.getByTestId('present-button').click();
  await expect(typing).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Hello')).toBeVisible();
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
});

test('a tab closed during a talk opens again on the view from before it', async ({ page }) => {
  await openBoard(page);
  await drawFrames(page);
  await page.mouse.wheel(60, 40);
  await expect.poll(async () => (await getView(page)).x).not.toBe(640);
  const before = await getView(page);

  await page.keyboard.press(`${MOD}+Enter`);
  await expect.poll(async () => (await getView(page)).zoom).toBeGreaterThan(2);
  await page.reload();
  await expect(page.getByTestId('present-button')).toBeVisible();
  await expectView(page, before);
});
