import { expect, test, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { MOD, drag, drawFrames, openAppMenu, openBoard, paste, pickTool } from './utils';

const RED_DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const URL = 'https://example.com/plan';

const icons = (page: Page) => page.locator('[data-board="true"] [data-link]');
const card = (page: Page) => page.getByRole('dialog', { name: 'Link', exact: true });
const words = (page: Page, text: string) => page.locator('[data-board="true"]').getByText(text, { exact: true });

const answerPreviews = (page: Page) =>
  page.route('**/api/link-preview', (route) => route.fulfill({ json: { title: 'The plan', icon: RED_DOT } }));

async function drawBox(page: Page) {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [740, 400]);
}

test.beforeEach(async ({ page }) => {
  await answerPreviews(page);
});

test('an address pasted on a node, a shape and the bare board shows its title, and no other site is asked', async ({ page, context, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL!) && !/^(data|blob):/.test(url)) outside.push(url);
  });
  await openBoard(page);
  await drawBox(page);
  await paste(page, URL);
  await expect(words(page, 'The plan')).toHaveCount(1);

  await pickTool(page, 'Mind map');
  await page.mouse.click(500, 550);
  await expect(words(page, 'Core Idea')).toBeVisible();
  await paste(page, URL);
  await expect(words(page, 'The plan')).toHaveCount(2);

  await page.mouse.click(1000, 200);
  await page.mouse.click(1000, 200);
  await paste(page, URL);
  await expect(words(page, 'The plan')).toHaveCount(3);
  await expect(icons(page)).toHaveCount(3);

  await pickTool(page, 'Arrow');
  await drag(page, [900, 450], [1150, 450]);
  await page.mouse.dblclick(1025, 450);
  await expect(page.locator('[contenteditable="true"]:focus')).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((text) => navigator.clipboard.writeText(text), URL);
  await page.keyboard.press(`${MOD}+v`);
  await expect(page.locator('[contenteditable="true"]:focus')).toHaveText(URL);
  await expect(icons(page)).toHaveCount(3);
  await icons(page).first().hover();
  await expect(card(page)).toContainText(URL);
  expect(outside).toEqual([]);
});

test('a link stays when its words are written over, and opens, changes and goes from the keyboard', async ({ page, context }) => {
  await context.route('https://example.*/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Opened' }));
  await openBoard(page);
  await drawBox(page);
  await page.keyboard.press('Alt+KeyK');
  await page.keyboard.type('example.com/plan');
  await page.keyboard.press('Enter');
  await expect(words(page, 'The plan')).toBeVisible();

  await words(page, 'The plan').dblclick();
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Mine');
  await page.mouse.click(1000, 600);
  await expect(words(page, 'Mine')).toBeVisible();
  await expect(icons(page)).toHaveCount(1);

  await words(page, 'Mine').click();
  const opening = context.waitForEvent('page');
  await page.keyboard.press('Alt+Enter');
  const opened = await opening;
  await expect(opened).toHaveURL(URL);
  expect(await opened.evaluate(() => window.opener)).toBeNull();
  await opened.close();

  await page.keyboard.press('Alt+KeyK');
  await expect(card(page).getByRole('link', { name: 'Open' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Address' })).toBeFocused();
  await page.keyboard.type('example.org');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Alt+KeyK');
  await expect(card(page)).toContainText('https://example.org/');

  await card(page).getByRole('button', { name: 'Remove' }).press('Enter');
  await expect(icons(page)).toHaveCount(0);
  await expect(words(page, 'Mine')).toBeVisible();
  await page.keyboard.press(`${MOD}+z`);
  await expect(icons(page)).toHaveCount(1);
});

test('a tap on a link in a talk opens its card and stays on the frame', async ({ page }) => {
  await openBoard(page);
  await drawFrames(page);
  await page.mouse.dblclick(460, 340);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await paste(page, URL);
  await expect(words(page, 'The plan')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByTestId('present-button').click();
  const bar = page.getByTestId('talk-bar');
  await expect(bar).toContainText('/ 2');
  const position = await bar.textContent();
  await page.waitForTimeout(1000);
  await icons(page).click({ force: true });
  await expect(card(page)).toBeVisible();
  await expect(bar).toHaveText(position!);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(bar).toBeVisible();
});

test('an exported picture shows the icon', async ({ page }) => {
  await openBoard(page);
  await drawBox(page);
  await paste(page, URL);
  await expect(words(page, 'The plan')).toBeVisible();
  await page.mouse.click(1000, 600);

  for (const [format, type] of [['png-white', 'image/png'], ['svg', 'image/svg+xml']]) {
    await openAppMenu(page);
    await page.getByTestId('app-menu-export-trigger').click();
    const downloading = page.waitForEvent('download');
    await page.getByTestId(`app-menu-export-${format}`).click();
    const { readFile } = await import('node:fs/promises');
    const file = await readFile(await (await downloading).path(), 'base64');
    const redCount = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      return data.filter((value, index) => index % 4 === 0 && value > 250 && data[index + 1] < 5 && data[index + 2] < 5).length;
    }, `data:${type};base64,${file}`);
    expect(redCount, format).toBeGreaterThan(50);
  }
});

test('a link reaches the other person in a room without a second look at the site', async ({ page, browser }) => {
  const room = createSharedRoom();
  const guest = await (await browser.newContext()).newPage();
  const previews: string[] = [];
  await guest.route('**/api/link-preview', (route) => {
    previews.push(route.request().url());
    return route.abort();
  });
  for (const person of [page, guest]) {
    await room.join(person);
    await person.goto('/?room=6f9619ff-8b86-4d01-b42d-00cf4fc964ff');
    await expect(person.getByTestId('live-board-button')).toBeVisible();
  }
  await drawBox(page);
  await paste(page, URL);
  await expect(words(guest, 'The plan')).toBeVisible();
  await icons(guest).click();
  await expect(card(guest)).toContainText(URL);
  expect(previews).toEqual([]);
  await guest.context().close();
});
