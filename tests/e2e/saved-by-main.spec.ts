import { expect, test, type Page } from '@playwright/test';
import saved from './fixtures/saved-by-main.json';
import { drag, elementCount, openBoard, pickTool, savedBoards } from './utils';

interface SavedDatabase {
  version: number;
  stores: { name: string; keyPath: string; indexes: (string | string[])[] }[];
  boards: object[];
  metadata: object[];
  chats?: object[];
}

async function seed(page: Page, saved: SavedDatabase) {
  await page.route('**/seed', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto('/seed');
  await page.evaluate(
    ({ version, stores, ...rows }) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('thinkix-storage-v2', version);
        opening.onerror = () => reject(opening.error);
        opening.onupgradeneeded = () => {
          for (const { name, keyPath, indexes } of stores) {
            const store = opening.result.createObjectStore(name, { keyPath });
            for (const index of indexes) store.createIndex(Array.isArray(index) ? `[${index.join('+')}]` : index, index);
          }
        };
        opening.onsuccess = () => {
          const names = stores.map(({ name }) => name as 'boards' | 'metadata' | 'chats');
          const writing = opening.result.transaction(names, 'readwrite');
          for (const name of names) for (const row of rows[name] ?? []) writing.objectStore(name).put(row);
          writing.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    saved,
  );
}

test('opens and saves a board drawn before the database was upgraded', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await seed(page, saved);

  await openBoard(page);
  await expect.poll(() => elementCount(page)).toBe(5);
  await expect(page.getByText('Core Idea')).toBeInViewport();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await pickTool(page, 'ellipse');
  await drag(page, [300, 550], [400, 620]);

  const [oldBoard] = saved.boards;
  await expect.poll(() => savedBoards(page)).toMatchObject([
    { id: oldBoard.id, name: 'Old plan', elements: [...oldBoard.elements.map(({ id, type }) => ({ id, type })), { shape: 'ellipse' }] },
  ]);
  await page.getByTestId('agent-toggle').click();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await expect(page.getByText('Your chats will be kept here.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('keeps boards and chats saved before private boards had comments', async ({ page }) => {
  const [board] = saved.boards;
  const messages = [{ id: 'm1', role: 'user', parts: [{ type: 'text', text: 'Draw the login flow' }] }];
  await seed(page, {
    ...saved,
    version: 20,
    stores: [...saved.stores, { name: 'chats', keyPath: 'id', indexes: [['updatedAt', 'title', 'id', 'boardId']] }],
    chats: [{ id: 'chat-1', title: 'Draw the login flow', boardId: board.id, messages, updatedAt: board.updatedAt }],
  });

  await openBoard(page);
  await expect.poll(() => elementCount(page)).toBe(5);
  await page.keyboard.press('c');
  await page.mouse.click(300, 600);
  await page.getByRole('textbox', { name: 'Add a comment' }).fill('Still here');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listitem').filter({ hasText: 'Still here' })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('comment-pin')).toHaveCount(1);
  await expect.poll(() => elementCount(page)).toBe(5);
  await page.getByTestId('agent-toggle').click();
  await page.getByRole('button', { name: 'Past chats' }).click();
  await expect(page.getByText('Draw the login flow')).toBeVisible();
});

test('does not greet someone as new when their board from before is empty', async ({ page }) => {
  await page.route('**/api/agent', (route) => route.fulfill({ json: { isConfigured: true } }));
  await seed(page, { ...saved, boards: saved.boards.map((board) => ({ ...board, elements: [] })) });
  await openBoard(page);
  await expect(page.getByRole('button', { name: 'Start from a template', exact: true })).toBeVisible();
  await expect(page.getByTestId('first-visit')).toHaveCount(0);
});
