import { expect, type Page } from '@playwright/test';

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

export function elementCount(page: Page) {
  return page.locator('[data-board="true"]').getAttribute('data-element-count').then(Number);
}

export function savedBoards(page: Page): Promise<SavedBoard[]> {
  return page.evaluate(
    () =>
      new Promise<never>((resolve, reject) => {
        const opening = indexedDB.open('thinkix-storage-v2');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction('boards').objectStore('boards').getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result as never);
          };
        };
      }),
  );
}
