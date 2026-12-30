import type { Page } from '@playwright/test';

export async function openPro(page: Page): Promise<void> {
  const isPage = ({ pathname }: URL) => ['/', '/plan', '/pricing'].includes(pathname);
  await page.route(isPage, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: body.replace('isProOpen\\":false', 'isProOpen\\":true') });
  });
}
