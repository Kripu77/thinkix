import { expect, test, type Page } from '@playwright/test';
import { drag, elementCount, openAppMenu, openBoard, pickTool, savedBoards } from './utils';

const DIAGRAMS = ['Flowchart', 'Architecture', 'Sequence', 'Class', 'State', 'Entity relationship'];

const NARROW_SHAPES = `flowchart LR
  a((Circle notes)) --> b(((Ring notes))) --> c[/Slanted notes/] --> d{{Hexagon notes}}
  e@{ shape: tri, label: "Triangle notes" } --> f@{ shape: flip-tri, label: "Flipped notes" } --> g@{ shape: h-cyl, label: "Disk notes" }`;

const TEN_MESSAGES = `sequenceDiagram
  autonumber 9
  Ann->>Bob: Hello
  Bob->>Ann: Hello back`;

async function openMermaid(page: Page) {
  await openBoard(page);
  await openAppMenu(page);
  await page.getByTestId('app-menu-file-trigger').click();
  await page.getByTestId('app-menu-import-mermaid').click();
  return page.getByRole('dialog');
}

const findBrokenLabels = (page: Page) =>
  page.locator('.board-host-svg [data-slate-string]').evaluateAll((texts) =>
    texts
      .filter((text) => new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size > 1)
      .map((text) => text.textContent),
  );

for (const name of DIAGRAMS) {
  test(`puts the ${name} example on the board as shapes whose text fits`, async ({ page }) => {
    const dialog = await openMermaid(page);
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', { name, exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Insert on board' }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(() => elementCount(page)).toBeGreaterThan(4);
    const overflowing = await page.locator('.board-host-svg foreignObject').evaluateAll((boxes) =>
      boxes
        .filter((box) => box.textContent?.trim())
        .filter((box) => {
          const text = document.createRange();
          text.selectNodeContents(box);
          const { width, height } = box.getBoundingClientRect();
          return text.getBoundingClientRect().width > width + 6 || text.getBoundingClientRect().height > height + 2;
        })
        .map((box) => box.textContent),
    );
    expect(overflowing).toEqual([]);
    expect(await findBrokenLabels(page)).toEqual([]);
    expect(await page.locator('.board-host-svg img').count()).toBe(0);
  });
}

for (const [name, source, label] of [
  ['a shape with little room', NARROW_SHAPES, 'Disk notes'],
  ['a message number above nine', TEN_MESSAGES, '10'],
]) {
  test(`keeps the label of ${name} on one line`, async ({ page }) => {
    const dialog = await openMermaid(page);
    await dialog.getByRole('textbox', { name: 'Mermaid' }).fill(source);
    await dialog.getByRole('button', { name: 'Insert on board' }).click();
    await expect(page.locator('.board-host-svg').getByText(label, { exact: true })).toBeVisible();
    expect(await findBrokenLabels(page)).toEqual([]);
  });
}

test('keeps shapes with long labels apart', async ({ page }) => {
  const dialog = await openMermaid(page);
  await dialog
    .getByRole('textbox', { name: 'Mermaid' })
    .fill('flowchart TD\n  a[/A rather long label in here/]\n  b[/Another rather long label/]');
  await dialog.getByRole('button', { name: 'Insert on board' }).click();
  const readShapes = async () => (await savedBoards(page)).flatMap(({ elements }) => elements).map(({ points }) => points!);
  await expect.poll(async () => (await readShapes()).length).toBe(2);
  const [left, right] = (await readShapes()).sort((a, b) => a[0][0] - b[0][0]);
  expect(right[0][0]).toBeGreaterThan(left[1][0]);
});

test('an arrow still meets the side of a shape that grew', async ({ page }) => {
  const dialog = await openMermaid(page);
  await dialog
    .getByRole('textbox', { name: 'Mermaid' })
    .fill('flowchart LR\n  a[Box] --> b@{ shape: h-cyl, label: "Disk notes" }');
  await dialog.getByRole('button', { name: 'Insert on board' }).click();
  const readArrow = async () => (await savedBoards(page)).flatMap(({ elements }) => elements).find(({ target }) => target);
  await expect.poll(async () => (await readArrow())?.target?.connection?.[0]).toBeCloseTo(0, 1);
});

test('puts a block diagram on the board as a picture', async ({ page }) => {
  const dialog = await openMermaid(page);
  await dialog.getByRole('textbox', { name: 'Mermaid' }).fill('block-beta\n  columns 2\n  a b');
  await dialog.getByRole('button', { name: 'Insert on board' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.board-host-svg img')).toHaveCount(1);
});

test('the Mermaid page opens its diagram as a new board and leaves the old one alone', async ({ page }) => {
  await openBoard(page);
  await pickTool(page, 'Frame');
  await drag(page, [300, 250], [620, 430]);
  await expect.poll(async () => (await savedBoards(page))[0].elements.length).toBe(1);
  const [old] = await savedBoards(page);

  await page.goto('/mermaid?room=team');
  const open = page.getByRole('button', { name: 'Open as a new board' });
  await page.locator('.board-host-svg').hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.getByRole('textbox', { name: 'Mermaid' }).fill('flowchart LR\n  a[One] -->');
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await expect(open).toBeDisabled();
  await page.getByRole('textbox', { name: 'Mermaid' }).fill('flowchart LR\n  a[One] --> b[Two]');
  await open.click();

  await expect(page).toHaveURL('/');
  await expect.poll(() => elementCount(page)).toBe(3);
  await expect(page.getByText('Two', { exact: true })).toBeInViewport();
  const boards = await savedBoards(page);
  expect(boards).toHaveLength(2);
  expect(boards.find(({ id }) => id === old.id)).toEqual(old);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the menu shows one list at a time, and a diagram goes in while the keyboard is open', async ({ page }) => {
    await openBoard(page);
    await page.getByTestId('app-menu-button').tap();
    await expect(page.getByTestId('app-menu-clear-board')).toHaveCount(0);
    await page.getByTestId('app-menu-file-trigger').tap();
    await expect(page.getByRole('menuitem', { name: 'Templates' })).toBeHidden();
    await expect(page.getByTestId('app-menu-clear-board')).toBeVisible();
    await page.getByTestId('app-menu-import-mermaid').tap();

    const sheet = page.getByRole('dialog');
    const source = sheet.getByRole('textbox', { name: 'Mermaid' });
    await source.tap();
    await source.fill('flowchart LR\n  a[One] --> b[Two]');
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { get: () => 500 });
      visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => {
      const { y, height } = (await sheet.boundingBox())!;
      return y + height;
    }).toBe(500);
    await expect(source).toBeFocused();
    await sheet.getByRole('button', { name: 'Insert on board' }).tap();
    await expect(sheet).toBeHidden();
    await expect.poll(() => elementCount(page)).toBe(3);
  });
});
