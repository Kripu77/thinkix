import { expect, test } from '@playwright/test';
import saved from './fixtures/saved-by-main.json';
import { drag, elementCount, openBoard, pickTool, savedBoards } from './utils';

// The fixture is a dump of what the release before chats and shared rooms stored.
test('opens and saves a board drawn before the database was upgraded', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await page.route('**/seed', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto('/seed');
  await page.evaluate(
    ({ version, stores, boards, metadata }) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('thinkix-storage-v2', version);
        opening.onerror = () => reject(opening.error);
        opening.onupgradeneeded = () => {
          for (const { name, keyPath, indexes } of stores) {
            const store = opening.result.createObjectStore(name, { keyPath });
            for (const index of indexes) store.createIndex(index, index);
          }
        };
        opening.onsuccess = () => {
          const writing = opening.result.transaction(['boards', 'metadata'], 'readwrite');
          for (const board of boards) writing.objectStore('boards').put(board);
          for (const row of metadata) writing.objectStore('metadata').put(row);
          writing.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    saved,
  );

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
