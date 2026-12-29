import { expect, test, type Page } from '@playwright/test';
import { FAKE_ROOM, fakeLiveblocks } from './helpers/liveblocks';
import { drag, pickTool } from './utils';

const pin = (page: Page) => page.getByRole('button', { name: /^Comment from/ });
const newComment = (page: Page) => page.getByRole('textbox', { name: 'Add a comment' });

async function getCorner(page: Page) {
  const box = (await pin(page).boundingBox())!;
  return [Math.round(box.x), Math.round(box.y + box.height)];
}

test('comments on a shape follow it, and can be answered, resolved, reopened and deleted', async ({ page }) => {
  await fakeLiveblocks(page);
  await page.goto(`/?room=${FAKE_ROOM}`);
  const panel = page.getByRole('complementary', { name: 'Comments' });
  const toolbarButton = page.getByRole('button', { name: 'Comment', exact: true });

  await toolbarButton.click();
  await expect(panel).toContainText('Click the board to add a comment.');
  await page.mouse.click(300, 600);
  await expect(newComment(page)).toBeFocused();
  await toolbarButton.click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New comment' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await pickTool(page, 'rectangle');
  await drag(page, [500, 300], [700, 420]);
  await page.getByRole('button', { name: 'Comment on the selection' }).click();
  await expect(newComment(page)).toBeFocused();
  await newComment(page).fill('Before payment?');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(newComment(page)).toHaveValue('Before payment?');
  await newComment(page).press('Enter');

  await page.getByRole('textbox', { name: 'Reply' }).fill('Yes, moving it');
  await page.getByRole('textbox', { name: 'Reply' }).press('Enter');
  await expect(panel).toContainText('1 reply');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  const [x, y] = await getCorner(page);
  expect(Math.hypot(x - 700, y - 300)).toBeLessThan(4);
  await drag(page, [600, 350], [700, 500]);
  await expect.poll(() => getCorner(page)).toEqual([x + 100, y + 150]);

  await pin(page).click();
  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await expect(pin(page)).toHaveCount(0);
  await page.keyboard.press('c');
  await panel.getByRole('radio', { name: 'Resolved' }).click();
  await panel.getByRole('button', { name: /Before payment/ }).click();
  await page.getByRole('button', { name: 'Reopen' }).click();
  await panel.getByRole('radio', { name: 'Open', exact: true }).click();
  await panel.getByRole('button', { name: /Before payment/ }).click();

  for (const text of ['Yes, moving it', 'Before payment?']) {
    const comment = page.getByRole('listitem').filter({ hasText: text, has: page.getByRole('button', { name: 'Comment options' }) });
    await comment.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(comment).toHaveCount(0);
  }
  await expect(panel).toContainText('Click the board to add a comment.');
});
