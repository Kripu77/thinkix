import { expect, test, type Locator } from '@playwright/test';
import { MOD, drag, elementCount, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let problems: string[];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.addInitScript(() => {
    for (const picker of ['showOpenFilePicker', 'showSaveFilePicker']) {
      Reflect.deleteProperty(window, picker);
      Reflect.deleteProperty(Window.prototype, picker);
    }
  });
  await openBoard(page);
});

test.afterEach(() => expect(problems).toEqual([]));

const TOOLS: [tool: string, saved: object][] = [
  ['rectangle', { type: 'geometry', shape: 'rectangle' }],
  ['Arrow', { type: 'arrow-line' }],
  ['Freehand', { type: 'scribble' }],
  ['Sticky note', {}],
];

for (const [tool, saved] of TOOLS) {
  test(`${tool} draws one element and it is still there after a reload`, async ({ page }) => {
    await pickTool(page, tool);
    await drag(page, [500, 250], [700, 400]);
    await expect.poll(async () => (await savedBoards(page))[0].elements).toMatchObject([saved]);
    await page.reload();
    await expect.poll(() => elementCount(page)).toBe(1);
  });
}

test('a click places a note ready to type in, and long text stays inside it', async ({ page }) => {
  await pickTool(page, 'Sticky note');
  await page.mouse.click(600, 400);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Everything the team agreed on today. '.repeat(12));

  const margins = () =>
    page.locator('.sticky-note').evaluate((note) => {
      const paper = note.querySelector('path')!.getBoundingClientRect();
      const text = note.querySelector('[data-slate-string]')!.getBoundingClientRect();
      return Math.min(text.left - paper.left, text.top - paper.top, paper.right - text.right, paper.bottom - text.bottom);
    });
  await expect.poll(margins).toBeGreaterThan(10);
  await page.keyboard.press('Escape');
  await expect.poll(async () => JSON.stringify((await savedBoards(page))[0].elements)).toContain('today. "');
  await page.reload();
  await expect.poll(margins).toBeGreaterThan(10);
});

test('undo takes back a resize, then the words, and redo brings both back', async ({ page }) => {
  const readShape = async () => {
    const [shape] = (await savedBoards(page))[0].elements;
    return shape && [shape.points[1][0] - shape.points[0][0], shape.text.children[0].text];
  };
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 350]);
  await expect.poll(readShape).toEqual([200, '']);
  await page.mouse.dblclick(600, 300);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Plan');
  await page.mouse.click(300, 600);
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
  await page.mouse.click(600, 300);
  await drag(page, [700, 350], [800, 450]);
  await expect.poll(readShape).toEqual([300, 'Plan']);

  for (const expected of [[200, 'Plan'], [200, '']]) {
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(readShape).toEqual(expected);
  }
  for (const expected of [[200, 'Plan'], [300, 'Plan']]) {
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(readShape).toEqual(expected);
  }
});

test('delete, duplicate, undo and redo work from the toolbar and the keyboard', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  await pickTool(page, 'Select');
  await page.mouse.click(900, 600);
  await page.keyboard.press(`${MOD}+a`);

  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect.poll(() => elementCount(page)).toBe(2);
  await page.keyboard.press(`${MOD}+a`);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => elementCount(page)).toBe(0);

  await page.getByTestId('undo-button').click();
  await expect.poll(() => elementCount(page)).toBe(2);
  await page.keyboard.press(`${MOD}+Shift+z`);
  await expect.poll(() => elementCount(page)).toBe(0);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => elementCount(page)).toBe(2);
  await page.keyboard.press(`${MOD}+a`);
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect.poll(() => elementCount(page)).toBe(0);
});

test('keys work right after drawing, and stop reaching the board once a text field has focus', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  await page.keyboard.press(`${MOD}+Shift+j`);
  await expect(page.getByTestId('agent-toggle')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press(`${MOD}+j`);
  const prompt = page.getByTestId('agent-prompt-textarea');
  await expect(prompt).toBeFocused();
  await prompt.fill('cut me');
  await prompt.press(`${MOD}+a`);
  await prompt.press(`${MOD}+x`);
  await expect(prompt).toHaveValue('');
  await prompt.press(`${MOD}+v`);
  await expect(prompt).toHaveValue('cut me');
  expect(await elementCount(page)).toBe(1);
  await page.keyboard.press(`${MOD}+j`);

  await pickTool(page, 'ellipse');
  await drag(page, [300, 450], [400, 550]);
  await page.keyboard.press('Backspace');
  await expect.poll(() => elementCount(page)).toBe(1);
});

test('a shape can be moved, and recoloured from its toolbar', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  const [before] = await expect
    .poll(async () => (await savedBoards(page))[0].elements.length)
    .toBe(1)
    .then(async () => (await savedBoards(page))[0].elements);
  await pickTool(page, 'Select');
  await drag(page, [600, 252], [650, 302]);
  await expect.poll(async () => (await savedBoards(page))[0].elements[0].points).not.toEqual(before.points);

  await page.getByRole('button', { name: 'Style', exact: true }).click();
  await page.locator('[data-testid^="color-swatch-"]').nth(3).click();
  const readFills = async () => (await savedBoards(page))[0].elements.map(({ fill }) => fill);
  await expect.poll(readFills).toEqual([expect.stringMatching(/^#/)]);
  const [fill] = await readFills();

  await page.keyboard.press('Escape');
  await pickTool(page, 'rectangle');
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const note = (event: Event) => {
      const { clientX, clientY } = event as PointerEvent;
      const host = document.querySelector('.plait-board-container')!;
      seen.push([event.type, clientX, clientY, (event.target as Element).outerHTML?.slice(0, 90), document.body.style.pointerEvents, /pointer-\S+/.exec(host.className)?.[0]].join(' '));
    };
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'dragstart']) addEventListener(type, note, true);
  });
  await drag(page, [900, 450], [1000, 550]);
  await page.waitForTimeout(1500);
  const report = await page.evaluate(() => ({
    seen: (window as unknown as { seen: string[] }).seen,
    drawn: [...document.querySelectorAll('g[plait-data-id]')].map((shape) => JSON.stringify(shape.getBoundingClientRect())),
    active: document.activeElement?.outerHTML.slice(0, 90),
    layers: [...document.querySelectorAll('[data-radix-popper-content-wrapper]')].map((layer) => layer.textContent),
  }));
  await expect.poll(readFills, JSON.stringify(report)).toEqual([fill, fill]);
});

test('the eraser removes what it touches and the laser leaves nothing behind', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  await pickTool(page, 'Laser');
  await drag(page, [450, 300], [750, 350]);
  expect(await elementCount(page)).toBe(1);
  await pickTool(page, 'Eraser');
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(800, 350);
  await page.mouse.up();
  await expect.poll(() => elementCount(page)).toBe(0);
});

test('erasing a connected shape takes its arrows, and a quick select-all and delete is safe', async ({ page }) => {
  const insertDiagram = async () => {
    await openAppMenu(page);
    await page.getByTestId('app-menu-file-trigger').click();
    await page.getByTestId('app-menu-import-mermaid').click();
    await page.getByRole('button', { name: 'Insert on board' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  };
  await insertDiagram();
  const total = 15;
  await expect.poll(() => elementCount(page)).toBe(total);
  await pickTool(page, 'Eraser');
  await page.getByText('Build it', { exact: true }).click();
  await expect.poll(() => elementCount(page)).toBe(total - 5);
  await pickTool(page, 'Select');

  for (let round = 0; round < 3; round++) {
    await page.keyboard.press(`${MOD}+a`);
    await page.keyboard.press('Backspace');
    await expect.poll(() => elementCount(page)).toBe(0);
    await insertDiagram();
  }
});

test('a mind map grows from the keyboard', async ({ page }) => {
  await pickTool(page, 'Mind map');
  await page.mouse.click(600, 350);
  await pickTool(page, 'Select');
  await page.keyboard.press(`${MOD}+a`);
  await page.keyboard.press('Tab');
  await page.keyboard.type('Idea');
  await page.mouse.click(900, 650);
  await expect.poll(async () => JSON.stringify((await savedBoards(page))[0].elements)).toContain('Idea');
});

test('mind map text fills its node at any size', async ({ page }) => {
  await pickTool(page, 'Mind map');
  await page.mouse.click(600, 350);
  const misalignment = () =>
    page.locator('.element-host foreignObject').evaluate((frame) => {
      const outer = frame.getBoundingClientRect();
      const text = frame.querySelector('[data-slate-string]')!.getBoundingClientRect();
      return Math.max(Math.abs(outer.width - text.width), Math.abs(outer.y + outer.height / 2 - text.y - text.height / 2));
    });
  await expect.poll(misalignment).toBeLessThan(2);

  await pickTool(page, 'Select');
  await page.keyboard.press(`${MOD}+a`);
  await page.getByTestId('selection-toolbar').getByRole('button', { name: 'Text' }).click();
  await page.getByRole('slider').press('End');
  await expect(page.locator('[data-slate-leaf]')).not.toHaveCSS('font-size', '18px');
  await expect.poll(misalignment).toBeLessThan(5);
});

test('a mind node moves and resizes on its own, in one undo step each', async ({ page }) => {
  const node = (text: string) => page.locator('.element-host foreignObject').filter({ hasText: text });
  const frame = async (text: string) => (await node(text).boundingBox())!;
  const dragBy = async (from: [number, number], by: [number, number]) => drag(page, from, [from[0] + by[0], from[1] + by[1]]);

  await pickTool(page, 'Mind map');
  await page.mouse.click(600, 350);
  await pickTool(page, 'Select');
  for (const text of ['First', 'Second']) {
    await page.mouse.click(580, 350);
    await page.keyboard.press('Tab');
    await expect(page.locator('[contenteditable="true"]')).toBeFocused();
    await page.keyboard.type(text);
    await page.mouse.click(300, 600);
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
  }

  const [root, first, second] = [await frame('Core'), await frame('First'), await frame('Second')];
  await dragBy([second.x + 10, second.y + 10], [-420, 120]);
  await expect.poll(async () => Math.round((await frame('Second')).x - second.x)).toBe(-420);
  expect(Math.round((await frame('Second')).y - second.y)).toBe(120);
  expect(await frame('First')).toEqual(first);
  expect(await frame('Core')).toEqual(root);

  await expect.poll(async () => JSON.stringify((await savedBoards(page))[0].elements)).toContain('"offset"');
  await page.reload();
  await expect
    .poll(async () => Math.round((await frame('Second')).x - (await frame('Core')).x))
    .toBe(Math.round(second.x - root.x - 420));

  const placed = await frame('Second');
  await page.mouse.click(placed.x + 10, placed.y + 10);
  const outline = (await page.locator('.selection-rectangle').first().boundingBox())!;
  const corner: [number, number] = [outline.x + outline.width - 5, outline.y + outline.height - 5];
  await dragBy(corner, [60, 40]);
  await expect.poll(async () => Math.round((await frame('Second')).width - placed.width)).toBe(60);
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(async () => Math.round((await frame('Second')).width - placed.width)).toBe(0);
  expect(Math.round((await frame('Second')).x)).toBe(Math.round(placed.x));
});

test('keys pick tools, Escape leaves them, and a double-click writes text', async ({ page }) => {
  const isPicked = (name: string) => expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('p');
  await isPicked('Freehand');
  await page.keyboard.press('Escape');
  await isPicked('Select');

  await page.keyboard.press('r');
  await drag(page, [300, 300], [420, 380]);
  await page.keyboard.press('h');
  await isPicked('Pan');
  await page.keyboard.press('v');

  await page.mouse.dblclick(700, 450);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('hop');
  await isPicked('Select');
  await page.mouse.click(900, 650);
  await expect.poll(async () => JSON.stringify((await savedBoards(page))[0].elements)).toContain('hop');
});

test('hand-drawn style redraws what is already there, and turns back off', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'rectangle');
  await drag(page, [500, 300], [700, 400]);
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(600, 350);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Plan');
  await page.mouse.click(300, 600);

  const outline = page.locator('.element-host path').first();
  const text = page.locator('.element-host .plait-text-container');
  const crisp = (await outline.getAttribute('d'))!;
  const toggle = page.getByRole('button', { name: 'Hand-drawn style' });
  await toggle.click();
  await expect(outline).not.toHaveAttribute('d', crisp);
  await expect(text).toHaveCSS('font-family', /^"?Shantell Sans/);

  await page.mouse.click(600, 350);
  await page.getByTestId('selection-toolbar').getByRole('button', { name: 'Text' }).click();
  await page.getByRole('radio', { name: 'Code', exact: true }).click();
  await expect(text.locator('[data-slate-leaf]')).toHaveCSS('font-family', /^"JetBrains Mono"/);
  await toggle.click();
  await expect(outline).toHaveAttribute('d', crisp);
});

test('the command palette finds tools, themes and actions from the keyboard', async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type('ellip');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('command-palette')).toBeHidden();
  await drag(page, [500, 300], [700, 400]);
  await expect.poll(() => elementCount(page)).toBe(1);

  await page.keyboard.press(`${MOD}+k`);
  await page.keyboard.type('dark');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('bold, italic and underline keys work on a picked shape and on the letters picked while writing', async ({ page }) => {
  const readLeaves = async () => (await savedBoards(page))[0].elements[0]?.text?.children;
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 350]);
  await page.mouse.dblclick(600, 300);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Big plan');
  for (const key of Array<string>(4).fill('Shift+ArrowLeft')) await page.keyboard.press(key);
  for (const key of ['b', 'i', 'u']) await page.keyboard.press(`${MOD}+${key}`);
  await page.mouse.click(300, 600);
  await expect.poll(readLeaves).toEqual([
    { text: 'Big ' },
    { text: 'plan', bold: true, italic: true, underlined: true },
  ]);

  await page.mouse.click(600, 300);
  for (const key of ['b', 'i', 'u']) await page.keyboard.press(`${MOD}+${key}`);
  await expect.poll(readLeaves).toEqual([{ text: 'Big plan' }]);

  await page.getByTestId('selection-toolbar').getByRole('button', { name: 'Text' }).click();
  await page.keyboard.press(`${MOD}+b`);
  await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
});

test('typed text is kept', async ({ page }) => {
  await pickTool(page, 'Text');
  await page.mouse.click(600, 350);
  await expect(page.locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type('Hello board');
  await page.mouse.click(900, 650);
  await expect.poll(async () => JSON.stringify((await savedBoards(page))[0].elements)).toContain('Hello board');
});

test('an image is stored with the board, not as a link that dies with the page', async ({ page }) => {
  const choosing = page.waitForEvent('filechooser');
  await pickTool(page, 'Image');
  await (await choosing).setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PIXEL });
  await expect.poll(async () => (await savedBoards(page))[0].elements[0]?.url).toMatch(/^data:image\/png/);
});

test('opening a file makes a new board and keeps the current one', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(1);

  await openAppMenu(page);
  const downloading = page.waitForEvent('download');
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByTestId('app-menu-save-file').click();
  const path = await (await downloading).path();

  const choosing = page.waitForEvent('filechooser');
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByTestId('app-menu-open-file').click();
  const { readFile } = await import('node:fs/promises');
  await (await choosing).setFiles({ name: 'Trip.thinkix', mimeType: 'application/json', buffer: await readFile(path) });

  await expect(page.getByRole('button', { name: 'Trip' })).toBeVisible();
  await expect.poll(async () => (await savedBoards(page)).map((board) => board.elements.length)).toEqual([1, 1]);
  await expect.poll(() => elementCount(page)).toBe(1);
});

test('a reload comes back to the same place and zoom', async ({ page }) => {
  await pickTool(page, 'rectangle');
  await drag(page, [500, 250], [700, 400]);
  const savedView = async () => (await savedBoards(page))[0].viewport;
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(savedView).toMatchObject({ zoom: 0.9 });
  const zoomedView = await savedView();
  await page.mouse.move(600, 500);
  await page.mouse.wheel(140, 90);
  const place = async () => {
    const box = await page.locator('.element-host > g').first().boundingBox();
    return [box!.x, box!.y, box!.width].map((value) => Math.round(value / 3));
  };
  await expect.poll(savedView).not.toEqual(zoomedView);
  const before = await place();
  await page.reload();
  await expect.poll(() => elementCount(page)).toBe(1);
  await expect.poll(place).toEqual(before);
});

for (const [format, type] of [['svg', 'image/svg+xml'], ['png-white', 'image/png'], ['jpg', 'image/jpeg']]) {
  test(`exports ${format} with the drawing in it`, async ({ page }) => {
    await pickTool(page, 'rectangle');
    await drag(page, [500, 250], [700, 400]);
    await openAppMenu(page);
    await page.getByTestId('app-menu-export-trigger').click();
    const downloading = page.waitForEvent('download');
    await page.getByTestId(`app-menu-export-${format}`).click();
    const { readFile } = await import('node:fs/promises');
    const file = await readFile(await (await downloading).path(), 'base64');
    const colourCount = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      return new Set(new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer)).size;
    }, `data:${type};base64,${file}`);
    expect(colourCount).toBeGreaterThan(1);
  });
}

test('every canvas mode draws, and the choice survives a reload', async ({ page }) => {
  await page.getByTestId('canvas-mode-trigger').click();
  for (const mode of ['dot', 'square', 'blueprint', 'isometric', 'ruled']) {
    await page.getByTestId(`canvas-mode-${mode}`).click();
    await expect(page.getByTestId(`canvas-mode-${mode}`)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.grid-layer > *').first()).toBeAttached();
  }
  await page.reload();
  await page.getByTestId('canvas-mode-trigger').click();
  await expect(page.getByTestId('canvas-mode-ruled')).toHaveAttribute('aria-checked', 'true');
});

test('markdown becomes a mind map that follows the board theme', async ({ page }) => {
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByRole('menuitem', { name: /markdown/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('# Trends\n- Agents\n- Security');
  await dialog.getByRole('button', { name: 'Insert on board' }).click();
  await expect(dialog).toBeHidden();
  const fill = async () => (await savedBoards(page))[0].elements[0]?.fill;
  await expect.poll(fill).toBeTruthy();

  for (const [theme, color] of [['dark', '#181b26'], ['starry', '#17344b'], ['soft', '#ffffff']]) {
    await openAppMenu(page);
    await page.getByTestId('app-menu-theme-trigger').click();
    await page.getByTestId(`app-menu-theme-${theme}`).click();
    await expect.poll(fill).toBe(color);
    await expect(page.getByRole('menu')).toHaveCount(0);
  }
});

for (const size of [{ width: 390, height: 844 }, { width: 1200, height: 700 }]) {
  test(`fits ${size.width}px with nothing spilling sideways`, async ({ page }) => {
    await page.setViewportSize(size);
    await expect(page.getByTestId('app-menu-button')).toBeInViewport();
    const spilling = await page.getByRole('button').evaluateAll((buttons) =>
      buttons
        .filter((button) => {
          const { left, right, width } = (button.closest('.overflow-x-auto') ?? button).getBoundingClientRect();
          return width > 0 && (left < 0 || right > innerWidth);
        })
        .map((button) => button.getAttribute('aria-label') ?? button.textContent),
    );
    expect(spilling).toEqual([]);
    await pickTool(page, 'Freehand');
    await drag(page, [120, 300], [250, 420]);
    await expect.poll(() => elementCount(page)).toBe(1);

    await pickTool(page, 'Select');
    await page.keyboard.press(`${MOD}+a`);
    await expect(page.getByRole('button', { name: 'Delete' })).toBeVisible();
    await pickTool(page, 'Select');
  });
}

test('sharing moves into the menu when the assistant leaves no room for its button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId('collaborate-button')).toBeVisible();
  await page.keyboard.press(`${MOD}+j`);
  await expect(page.getByTestId('collaborate-button')).toBeHidden();
  await openAppMenu(page);
  await expect(page.getByTestId('app-menu-start-collaboration')).toBeVisible();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('a board can be renamed and deleted, by tap or from the keyboard', async ({ page }) => {
    const longName = 'x'.repeat(60);
    const names = async () => (await savedBoards(page)).map(({ name }) => name).sort();
    const openSwitcher = () => page.getByRole('button', { name: /My Board|Trip/ }).tap();

    await openSwitcher();
    await page.getByText('New board').tap();
    await page.getByRole('dialog').getByRole('textbox').fill('Trip');
    await page.keyboard.press('Enter');
    await expect.poll(names).toEqual(['My Board', 'Trip']);

    await openSwitcher();
    const rename = page.getByRole('button', { name: 'Rename Trip' });
    await expect(rename).toHaveCSS('opacity', '1');
    await expect(async () => {
      await page.keyboard.press('Tab');
      await expect(rename).toBeFocused({ timeout: 100 });
    }).toPass({ timeout: 5000 });
    await page.keyboard.press('Enter');
    await page.keyboard.press(`${MOD}+a`);
    await page.keyboard.type(longName);
    await page.keyboard.press('Enter');
    await expect.poll(names).toEqual(['My Board', longName]);

    await page.getByRole('button', { name: `Delete ${longName}` }).tap();
    await page.getByRole('button', { name: 'Delete board' }).tap();
    await expect.poll(names).toEqual(['My Board']);
  });

  for (const size of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
    test(`every tool, delete and undo stay in reach at ${size.width}px`, async ({ page }) => {
      await page.setViewportSize(size);
      const bar = page.getByTestId('board-toolbar');
      const selectionBar = page.getByTestId('selection-toolbar');
      const isReachable = (button: Locator) => expect(button).toBeInViewport({ ratio: 1 });

      await isReachable(bar.getByRole('button', { name: 'Undo' }));
      await bar.getByRole('button', { name: 'More tools' }).tap();
      await isReachable(page.getByRole('button', { name: 'Image' }));
      await page.getByRole('button', { name: 'Rectangle', exact: true }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await drag(page, [40, 90], [320, size.height - 80]);

      const remove = selectionBar.getByRole('button', { name: 'Delete' });
      await isReachable(remove);
      await expect(async () => {
        const [button, selection, tools] = await Promise.all([remove, selectionBar, bar].map((part) => part.boundingBox()));
        expect(Math.min(button!.width, button!.height)).toBeGreaterThanOrEqual(44);
        expect(selection!.y + selection!.height).toBeLessThanOrEqual(tools!.y);
      }).toPass({ timeout: 2000 });

      await remove.tap();
      await expect.poll(() => elementCount(page)).toBe(0);
      await bar.getByRole('button', { name: 'Undo' }).tap();
      await expect.poll(() => elementCount(page)).toBe(1);
    });
  }
});
