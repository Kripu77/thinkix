import { expect, test, type Page } from '@playwright/test';
import { createSharedRoom } from './helpers/shared-room';
import { MOD, drag, elementCount, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const GREEN = '#10b981';
const ORANGE = '#f97316';
const TINT = (rgb: string) => `rgba(${rgb}, 0.14)`;

const bar = (page: Page) => page.getByTestId('style-bar');
const pick = (page: Page, name: string) => bar(page).getByRole('radio', { name, exact: true }).click();
const expectTyping = (page: Page) => expect(page.locator('[contenteditable="true"]')).toBeFocused();
const expectSaved = (page: Page, looks: object[]) =>
  expect.poll(async () => (await savedBoards(page))[0]?.elements).toEqual(looks.map((look) => expect.objectContaining(look)));

test('each tool draws with the look on the bar', async ({ page }) => {
  await openBoard(page);
  await expect(bar(page)).toHaveCount(0);

  await pickTool(page, 'rectangle');
  await pick(page, 'Green');
  await drag(page, [150, 250], [380, 90]);
  await pickTool(page, 'Freehand');
  await pick(page, 'Orange');
  await pick(page, 'Thick');
  await drag(page, [350, 250], [450, 330]);
  await pickTool(page, 'Arrow');
  await pick(page, 'Green');
  await pick(page, 'Elbow');
  await bar(page).getByRole('button', { name: 'Arrowhead at the start' }).click();
  await drag(page, [500, 250], [650, 330]);
  await pickTool(page, 'Sticky note');
  await pick(page, 'Blue');
  await page.mouse.click(250, 500);
  await pickTool(page, 'Text');
  await pick(page, 'Orange');
  await pick(page, 'Code');
  await page.mouse.click(600, 500);
  await expectTyping(page);
  await page.keyboard.type('Hi');

  await expectSaved(page, [
    { fill: TINT('16, 185, 129'), strokeColor: GREEN },
    { strokeColor: ORANGE, strokeWidth: 12 },
    { shape: 'elbow', strokeColor: GREEN, source: { marker: 'arrow' }, target: { marker: 'arrow' } },
    { fill: '#AED6F1' },
    { text: expect.objectContaining({ children: [{ text: 'Hi', color: ORANGE, 'font-family': 'JetBrains Mono' }] }) },
  ]);

  await pickTool(page, 'ellipse');
  await expect(bar(page).getByRole('radio', { name: 'Green' })).toBeChecked();
});

test('one press recolours a shape, one undo takes it back, and plain saves no colour', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 250], [450, 350]);
  await openAppMenu(page);
  await page.getByTestId('app-menu-theme-trigger').press('ArrowRight');
  await page.getByTestId('app-menu-theme-dark').click();
  await expectSaved(page, [{ strokeColor: '#e5e7eb' }]);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.mouse.click(300, 300);
  await pick(page, 'Plain');
  await expect.poll(async () => (await savedBoards(page))[0].elements[0]).not.toHaveProperty('strokeColor');

  await pick(page, 'Green');
  await expectSaved(page, [{ fill: TINT('16, 185, 129'), strokeColor: GREEN }]);
  await page.mouse.move(600, 600);
  await page.keyboard.press(`${MOD}+z`);
  await expect(bar(page).getByRole('radio', { name: 'Plain' })).toBeChecked();

  await pick(page, 'Green');
  await pick(page, 'Plain');
  await pickTool(page, 'ellipse');
  await expect(bar(page).getByRole('radio', { name: 'Plain' })).toBeChecked();
  await drag(page, [600, 250], [750, 350]);
  await expect.poll(async () => (await savedBoards(page))[0]?.elements.length).toBe(2);
  for (const element of (await savedBoards(page))[0].elements) {
    expect(element).not.toHaveProperty('fill');
    expect(element).not.toHaveProperty('strokeColor');
  }
});

test('one undo restores partly bold words, and redo still works', async ({ page }) => {
  const readLeaves = async () => (await savedBoards(page))[0]?.elements[0]?.text?.children;
  const mixed = [{ text: 'Big ' }, { text: 'plan', bold: true }];
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 350]);
  await page.mouse.dblclick(600, 300);
  await expectTyping(page);
  await expect(bar(page)).toBeVisible();
  await page.keyboard.type('Big plan');
  for (const key of Array<string>(4).fill('Shift+ArrowLeft')) await page.keyboard.press(key);
  await page.keyboard.press(`${MOD}+b`);
  await page.mouse.click(300, 600);
  await expect.poll(readLeaves).toEqual(mixed);

  await page.mouse.click(600, 300);
  await pick(page, 'Code');
  await bar(page).getByRole('button', { name: 'Text style' }).click();
  await page.getByRole('button', { name: 'Bold' }).click();
  await expect.poll(readLeaves).toEqual([{ text: 'Big plan', 'font-family': 'JetBrains Mono' }]);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(readLeaves).toEqual(mixed.map((leaf) => ({ ...leaf, 'font-family': 'JetBrains Mono' })));
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(readLeaves).toEqual(mixed);
  await page.keyboard.press(`${MOD}+Shift+z`);
  await page.keyboard.press(`${MOD}+Shift+z`);
  await expect.poll(readLeaves).toEqual([{ text: 'Big plan', 'font-family': 'JetBrains Mono' }]);
});

test('an arrow pulled out of a shape stays an elbow after Curved was picked', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'Arrow');
  await pick(page, 'Curved');
  await drag(page, [200, 500], [350, 600]);
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [650, 350]);
  await drag(page, [666, 300], [850, 500]);
  await expect.poll(async () => (await savedBoards(page))[0]?.elements.map(({ shape }) => shape)).toEqual(['curve', 'rectangle', 'elbow']);
});

test('several picked things each take a colour in their own way, in one undo step', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [200, 250], [350, 350]);
  await pickTool(page, 'Arrow');
  await drag(page, [450, 250], [600, 350]);
  await pickTool(page, 'Sticky note');
  await page.mouse.click(800, 400);
  await expectTyping(page);
  await page.mouse.click(300, 600);
  await expect(bar(page)).toHaveCount(0);
  await drag(page, [150, 200], [950, 600]);
  await expect(bar(page).getByRole('group', { name: 'Colour' }).getByRole('radio', { checked: true })).toHaveCount(0);

  await pick(page, 'Green');
  await expect(bar(page).getByRole('radio', { name: 'Green' })).toBeChecked();
  await expectSaved(page, [
    { fill: TINT('16, 185, 129'), strokeColor: GREEN },
    { strokeColor: GREEN },
    { fill: '#ABEBC6', strokeColor: '#27AE60' },
  ]);
  await page.keyboard.press(`${MOD}+z`);
  await expect(bar(page).getByRole('group', { name: 'Colour' }).getByRole('radio', { checked: true })).toHaveCount(0);
  await expect.poll(async () => (await savedBoards(page))[0].elements[1]).not.toHaveProperty('strokeColor', GREEN);
});

test('the bar leaves the caret and the picked letters where they are', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'Text');
  await page.mouse.click(400, 350);
  await expectTyping(page);
  await page.keyboard.type('hello world');
  for (const key of Array<string>(5).fill('ArrowLeft')) await page.keyboard.press(key);
  await pick(page, 'Orange');
  await page.keyboard.type('my ');
  const readSelection = () => page.evaluate(() => getSelection()!.toString());
  await expect(async () => {
    await page.keyboard.press('Shift+ArrowRight');
    expect(await readSelection()).toBe('world');
  }).toPass();
  await page.waitForTimeout(200);
  await pick(page, 'Code');
  await expect.poll(readSelection).toBe('world');

  await bar(page).getByRole('button', { name: 'Text style' }).click();
  const thumb = (await page.getByRole('slider').boundingBox())!;
  await drag(page, [thumb.x + 8, thumb.y + 8], [thumb.x + 60, thumb.y + 8]);
  await expectTyping(page);
  await page.keyboard.type('board');
  await expect(page.locator('[data-slate-editor]')).toHaveText('hello my board');
});

test('the bar hides for other tools, comments and talks, and a new tool lets go of the selection', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 250], [450, 350]);
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
  await pickTool(page, 'Arrow');
  await expect(page.getByTestId('selection-toolbar')).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
  await pickTool(page, 'Frame');
  await drag(page, [600, 250], [800, 400]);
  await pickTool(page, 'Arrow');
  for (const tool of ['Eraser', 'Laser', 'Frame', 'Comments']) {
    await pickTool(page, tool);
    await expect(bar(page)).toHaveCount(0);
    await pickTool(page, 'Arrow');
    await expect(bar(page)).toBeVisible();
  }
  await page.locator('[data-present]').click();
  await expect(bar(page)).toHaveCount(0);
});

test('on a shared board a colour reaches the others and leaves their next look alone', async ({ page: host, browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const room = createSharedRoom();
  await room.join(host);
  await room.join(guest);
  await openBoard(host);
  await pickTool(host, 'rectangle');
  await drag(host, [300, 250], [450, 350]);
  await host.getByTestId('collaborate-button').click();
  await expect(host).toHaveURL(/\?room=/);
  await guest.goto(host.url());
  await expect.poll(() => elementCount(guest)).toBe(1);

  await host.mouse.dblclick(375, 300);
  await expectTyping(host);
  await host.keyboard.type('Hi');
  await pick(host, 'Green');
  await host.keyboard.press('Escape');
  await bar(host).getByRole('button', { name: 'Text style' }).click();
  const bold = host.getByRole('button', { name: 'Bold' });
  await bold.click();
  await host.getByLabel('Text colour').getByRole('radio').first().click();
  await bold.click();
  await host.keyboard.press('Escape');
  await pick(host, 'Code');
  const words = (page: Page) => page.locator('[data-slate-leaf]', { hasText: 'Hi' });
  await expect(words(guest)).toHaveCSS('font-family', /JetBrains Mono/);
  await expect(guest.locator(`.element-host [stroke="${GREEN}"]`).first()).toBeVisible();

  await host.keyboard.press(`${MOD}+z`);
  await host.keyboard.press(`${MOD}+z`);
  await expect(words(guest).locator('strong')).toBeVisible();
  await host.keyboard.press(`${MOD}+Shift+z`);
  await expect(words(guest).locator('strong')).toHaveCount(0);

  await pickTool(guest, 'rectangle');
  await expect(bar(guest).getByRole('radio', { name: 'Plain' })).toBeChecked();
  await expect(bar(guest).getByRole('radio', { name: 'Normal' })).toBeChecked();
});

test('the keyboard reaches every choice and draws nothing by accident', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 250], [450, 350]);
  await bar(page).getByRole('radio', { name: 'Plain' }).focus();
  for (const name of ['Yellow', 'Blue']) {
    await page.keyboard.press('ArrowRight');
    await expect(bar(page).getByRole('radio', { name })).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('radio', { name: 'Blue' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(bar(page).getByRole('button', { name: 'Style', exact: true })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar(page).getByRole('button', { name: 'Style', exact: true })).toBeFocused();
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
  await expectSaved(page, [{ strokeColor: '#3b82f6' }]);
});

test('the bar, the selection bar and the top corners never touch', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [300, 130], [450, 250]);
  for (const width of [1440, 1180, 1024, 820, 700, 560, 400]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(async () => {
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll('.plait-board-attached')]
          .filter((box) => !box.parentElement!.closest('.plait-board-attached'))
          .map((box) => box.getBoundingClientRect())
          .filter((box) => box.width > 0)
          .map(({ left, top, right, bottom }) => ({ left, top, right, bottom })),
      );
      const touching = boxes.flatMap((one, index) =>
        boxes
          .slice(index + 1)
          .filter((other) => one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom),
      );
      expect(boxes.length).toBeGreaterThan(4);
      expect(touching, `at ${width}px`).toEqual([]);
    }).toPass({ timeout: 3000 });
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });

  test('the bar sits above the tools, in reach, with the fonts inside Aa', async ({ page }) => {
    await openBoard(page);
    await page.getByTestId('board-toolbar').getByRole('button', { name: 'More tools' }).tap();
    await page.getByRole('button', { name: 'Rectangle', exact: true }).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await bar(page).getByRole('radio', { name: 'Green' }).tap();
    for (const button of await bar(page).getByRole('button').or(bar(page).getByRole('radio')).all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const [style, tools] = await Promise.all([bar(page), page.getByTestId('board-toolbar')].map((box) => box.boundingBox()));
    expect(style!.y + style!.height).toBeLessThanOrEqual(tools!.y);

    await bar(page).getByRole('button', { name: 'Text style' }).tap();
    await page.getByRole('radio', { name: 'Code' }).tap();
    await expect(page.getByRole('radio', { name: 'Code' })).toBeChecked();
    await page.keyboard.press('Escape');
    await drag(page, [60, 150], [260, 300]);
    await expectSaved(page, [{ strokeColor: GREEN }]);
  });
});
