import { expect, test } from '@playwright/test';

const SITE = 'https://www.thinkix.app';

test.use({ javaScriptEnabled: false });

test('every page in the sitemap describes itself without JavaScript', async ({ page, request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, address]) => address.replace(SITE, ''));
  expect(paths).toContain('/');
  const words = new Set<string>();

  for (const path of paths) {
    expect((await page.goto(path))?.status(), path).toBe(200);
    await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', SITE + path.replace(/^\/$/, ''));
    await expect(page.locator('meta[name="robots"]'), path).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 }), path).toHaveCount(1);
    words.add(await page.title());
    words.add((await page.locator('meta[name="description"]').getAttribute('content'))!);
  }
  expect(words.size).toBe(paths.length * 2);

  await page.goto('/');
  for (const path of paths.slice(1)) await expect(page.locator(`a[href="${path}"]`)).toBeVisible();
});

test('the plan page and a page that does not exist stay out of search', async ({ page }) => {
  await page.goto('/plan');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  expect((await page.goto('/nothing-here'))?.status()).toBe(404);
});

test.describe('in a shared room', () => {
  test.use({ javaScriptEnabled: true });

  test('links between the pages and back to the board stay in the room', async ({ page }) => {
    await page.goto('/about?room=team');
    await expect(page.getByRole('link', { name: 'Open a board' })).toHaveAttribute('href', '/?room=team');
    await page.getByRole('link', { name: 'Pricing' }).click();
    await expect(page).toHaveURL('/pricing?room=team');
    await expect(page.getByRole('link', { name: 'Back to the board' })).toHaveAttribute('href', '/?room=team');
  });
});
