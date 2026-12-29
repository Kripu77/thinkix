import { expect, test } from '@playwright/test';

test('an outside image is never requested, wherever the page got it from', async ({ page }) => {
  const requested: string[] = [];
  await page.route('https://outside.example/**', (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  await page.goto('/');

  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) => resolve(effectiveDirective));
        new Image().src = 'https://outside.example/leak.png?board=secret';
      }),
  );

  expect(blocked).toBe('img-src');
  expect(requested).toEqual([]);
});
