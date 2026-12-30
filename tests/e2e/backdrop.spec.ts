import { expect, test, type Page } from '@playwright/test';

const INK = '[data-drawn] canvas';

async function openPricing(page: Page) {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.setViewportSize({ width: 800, height: 300 });
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const drawArrays = prototype.drawArrays;
    prototype.drawArrays = function (...shape) {
      document.documentElement.dataset.draws = `${Number(document.documentElement.dataset.draws ?? 0) + 1}`;
      drawArrays.apply(this, shape);
    };
  });
  await page.goto('/pricing');
  return errors;
}

const countDraws = (page: Page) =>
  page.evaluate(async () => {
    const before = Number(document.documentElement.dataset.draws);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return Number(document.documentElement.dataset.draws) - before;
  });

const setTabHidden = (page: Page, isHidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, isHidden);

test('stops drawing in a hidden tab and off screen, then carries on', async ({ page }) => {
  await openPricing(page);
  await expect(page.locator(INK)).toBeAttached();
  await expect.poll(() => countDraws(page)).toBeGreaterThan(0);

  await setTabHidden(page, true);
  await expect.poll(() => countDraws(page)).toBe(0);
  await setTabHidden(page, false);
  await expect.poll(() => countDraws(page)).toBeGreaterThan(0);

  await page.evaluate(() => {
    document.querySelector('main')?.style.setProperty('padding-bottom', '2000px');
    window.scrollTo(0, 1500);
  });
  await expect.poll(() => countDraws(page)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => countDraws(page)).toBeGreaterThan(0);
});

test('holds one still picture for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPricing(page);
  await expect(page.locator(INK)).toBeAttached();
  await expect(page.locator('html')).toHaveAttribute('data-draws');
  await expect.poll(() => countDraws(page)).toBe(0);
});

test('leaves the plain page when the graphics are lost', async ({ page }) => {
  const errors = await openPricing(page);
  await page.locator(INK).evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  await expect(page.locator(INK)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open a board' })).toBeVisible();
  expect(errors).toEqual([]);
});
