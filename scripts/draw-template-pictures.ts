import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { listBoardFiles } from '../features/templates/list';
import { readBoardFile } from '../features/templates/read-board-file';

const ADDRESS = process.argv[2] ?? 'http://localhost:3000';
const FOLDER = 'public/template-pictures';
const DATABASE = 'thinkix-storage-v2';
const THEMES = { light: 'default', dark: 'dark' };

const boards = await Promise.all(
  listBoardFiles().flatMap((file) =>
    Object.entries(THEMES).map(async ([look, themeColorMode]) => ({
      id: `${file}-${look}`,
      name: file,
      elements: await readBoardFile(file),
      theme: { themeColorMode },
      viewport: { zoom: 1 },
      createdAt: 1,
      updatedAt: 1,
    })),
  ),
);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(ADDRESS);
await page.locator('.board-host-svg').waitFor();
await page.evaluate(
  ([database, rows]) =>
    new Promise<void>((resolve) => {
      const opening = indexedDB.open(database);
      opening.onsuccess = () => {
        const saving = opening.result.transaction('boards', 'readwrite');
        rows.forEach((row) => saving.objectStore('boards').put(row));
        saving.oncomplete = () => resolve(opening.result.close());
      };
    }),
  [DATABASE, boards] as const,
);
await page.reload();

const readPictures = () =>
  page.evaluate(
    (database) =>
      new Promise<[string, number[]][]>((resolve) => {
        const opening = indexedDB.open(database);
        opening.onsuccess = () => {
          const reading = opening.result.transaction('pictures').objectStore('pictures').getAll();
          reading.onsuccess = async () => {
            opening.result.close();
            const drawn = reading.result.filter(({ blob }) => blob);
            resolve(await Promise.all(drawn.map(async ({ boardId, blob }) => [boardId, [...new Uint8Array(await blob.arrayBuffer())]] as [string, number[]])));
          };
        };
      }),
    DATABASE,
  );

await mkdir(FOLDER, { recursive: true });
await expect.poll(async () => (await readPictures()).length, { intervals: [3000], timeout: 300_000 }).toBe(boards.length);
const pictures = await readPictures();
await Promise.all(pictures.map(([id, bytes]) => writeFile(`${FOLDER}/${id}.webp`, Buffer.from(bytes))));
console.log(`Drew ${pictures.length} pictures`);
await browser.close();
