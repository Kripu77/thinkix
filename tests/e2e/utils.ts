import { expect, type Locator, type Page } from '@playwright/test';

export const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const SHAPES_MENU = ['rectangle', 'ellipse', 'diamond', 'triangle', 'roundRectangle', 'parallelogram', 'trapezoid', 'pentagon', 'hexagon', 'octagon', 'star', 'cloud'];

export interface SavedBoard {
  id: string;
  name: string;
  viewport: { zoom: number; origination?: [number, number] };
  elements: {
    id: string;
    frameId?: string;
    type: string;
    shape?: string;
    points?: [number, number][];
    url?: string;
    fill?: string;
    text?: { children: object[] };
    children?: unknown[];
    source?: { boundId?: string };
    target?: { boundId?: string };
  }[];
}

export async function openBoard(page: Page) {
  await page.goto('/');
  await expect(page.locator('[data-board="true"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeVisible();
}

export async function openAppMenu(page: Page) {
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.getByTestId('app-menu-button').click();
  await expect(page.getByRole('menu').first()).toHaveCSS('opacity', '1');
}

export async function pickTool(page: Page, tool: string) {
  if (SHAPES_MENU.includes(tool)) {
    await page.getByTestId('shapes-dropdown-trigger').click();
    await page.getByTestId(`shape-tool-${tool}`).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
  } else {
    await page.getByRole('button', { name: tool, exact: true }).click();
  }
}

export async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

export const getView = (page: Page) =>
  page.evaluate(() => {
    const { a, e, f } = document.querySelector<SVGSVGElement>('.board-host-svg')!.getScreenCTM()!;
    return { zoom: Number(a.toFixed(2)), x: Math.round(e), y: Math.round(f) };
  });

// Plait leaves the scroll alone when it is less than a pixel off.
export const expectView = (page: Page, view: Awaited<ReturnType<typeof getView>>) =>
  expect
    .poll(async () => {
      const { zoom, x, y } = await getView(page);
      return Math.max(Math.abs(zoom - view.zoom) * 100, Math.abs(x - view.x), Math.abs(y - view.y));
    })
    .toBeLessThanOrEqual(1);

// Playwright has no on-screen keyboard. Safari's covers the page like this one.
export const coverWithKeyboard = (page: Page, height: number) =>
  page.evaluate((covered) => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - covered });
    visualViewport!.dispatchEvent(new Event('resize'));
  }, height);

export function elementCount(page: Page) {
  return page.locator('[data-board="true"]').getAttribute('data-element-count').then(Number);
}

export const readTable = <Row>(page: Page, table: string): Promise<Row[]> =>
  page.evaluate(
    (name) =>
      new Promise<never>((resolve, reject) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction(name).objectStore(name).getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result as never);
          };
        };
      }),
    table,
  );

export const savedBoards = (page: Page) => readTable<SavedBoard>(page, 'boards');

export const putRows = (page: Page, table: string, rows: object[]) =>
  page.evaluate(
    ([name, added]) =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onsuccess = () => {
          const writing = opening.result.transaction(name, 'readwrite');
          added.forEach((row) => writing.objectStore(name).put(row));
          writing.oncomplete = () => resolve(opening.result.close());
        };
      }),
    [table, rows] as const,
  );

interface Corners {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export async function drawFrames(page: Page): Promise<Corners[]> {
  for (const x of [300, 700]) {
    await pickTool(page, 'Frame');
    await drag(page, [x, 250], [x + 320, 430]);
    await page.keyboard.press('Enter');
  }
  const readFrames = async () =>
    (await savedBoards(page)).flatMap(({ elements }) => elements).filter(({ type }) => type === 'frame');
  await expect.poll(async () => (await readFrames()).length).toBe(2);
  return (await readFrames()).map(({ points }) => {
    const [[left, top], [right, bottom]] = points!;
    return { left, top, right, bottom };
  });
}

export const expectFitted = (bar: Locator, frame: Corners) =>
  expect
    .poll(() =>
      bar.evaluate((element, { left, top, right, bottom }) => {
        const toScreen = document.querySelector<SVGSVGElement>('.board-host-svg')!.getScreenCTM()!;
        const start = new DOMPoint(left, top).matrixTransform(toScreen);
        const end = new DOMPoint(right, bottom).matrixTransform(toScreen);
        const isInside = start.x > -2 && start.y > -2 && end.x < innerWidth + 2 && end.y < element.getBoundingClientRect().top;
        return isInside && Math.max((end.x - start.x) / innerWidth, (end.y - start.y) / innerHeight) > 0.7;
      }, frame),
    )
    .toBe(true);

export const paste = (page: Page, text: string) =>
  page.evaluate((pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', pasted);
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);

export const openBoardMenu = (page: Page) => page.getByTestId('board-switcher').click();

export async function switchBoard(page: Page, name: string) {
  await openBoardMenu(page);
  await page.getByRole('menuitem', { name, exact: true }).click();
}

export async function addBoard(page: Page, name: string) {
  await openBoardMenu(page);
  await page.getByRole('menuitem', { name: 'New board' }).click();
  await page.getByRole('textbox', { name: 'Board name' }).fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('board-switcher')).toHaveText(name);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function openBoardsPage(page: Page) {
  await openBoardMenu(page);
  await page.getByRole('menuitem', { name: /^All boards/ }).click();
}

export async function pickFromCard(page: Page, name: string, choice: string) {
  await page.getByRole('button', { name: `More for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: choice }).click();
}

export const leaveBoardsPage = (page: Page) => page.getByRole('button', { name: 'Back to the board' }).click();

export async function renameBoard(page: Page, name: string, next: string) {
  await openBoardsPage(page);
  await pickFromCard(page, name, 'Rename');
  await page.getByRole('textbox', { name: `Rename ${name}` }).fill(next);
  await page.keyboard.press('Enter');
  await leaveBoardsPage(page);
}
