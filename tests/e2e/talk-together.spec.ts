import { expect, test, type Browser, type Page } from '@playwright/test';
import { FAKE_ROOM, fakeLiveblocks } from './helpers/liveblocks';
import { createSharedRoom } from './helpers/shared-room';
import { MOD, drag, elementCount, expectView, getView, pickTool, savedBoards } from './utils';

// Someone who arrives during a talk follows it without being asked.
const ARRIVAL_MS = 3000;
const PHONE = { width: 500, height: 800 };
type Frame = { left: number; top: number; right: number; bottom: number };

const card = (page: Page) => page.getByTestId('follow-card');
const button = (page: Page, name: string) => card(page).getByRole('button', { name });
const cursors = (page: Page) => page.getByTestId('remote-cursor');
const laser = (page: Page) => page.locator('canvas.laser-pointer');

async function openSharedRoom(browser: Browser) {
  const room = createSharedRoom();
  async function open(name: string, viewport = { width: 1280, height: 720 }) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.addInitScript((own) => localStorage.setItem('thinkix:collaboration:name', own), name);
    const { loseConnection } = await room.join(page);
    await page.goto(`/?room=${FAKE_ROOM}`);
    await expect(page.locator('[data-board="true"]')).toBeVisible();
    return { page, loseConnection };
  }
  return { ...room, open };
}

async function drawFrames(page: Page): Promise<Frame[]> {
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

/** The frame is whole on the screen and fills it one way or the other. */
const expectFitted = (page: Page, frame: Frame) =>
  expect
    .poll(() =>
      page.evaluate(({ left, top, right, bottom }) => {
        const toScreen = document.querySelector<SVGSVGElement>('.board-host-svg')!.getScreenCTM()!;
        const start = new DOMPoint(left, top).matrixTransform(toScreen);
        const end = new DOMPoint(right, bottom).matrixTransform(toScreen);
        const isInside = start.x > -2 && start.y > -2 && end.x < innerWidth + 2 && end.y < innerHeight + 2;
        return isInside && Math.max((end.x - start.x) / innerWidth, (end.y - start.y) / innerHeight) > 0.7;
      }, frame),
    )
    .toBe(true);

const countRedPixels = (page: Page) =>
  laser(page).evaluate((canvas: HTMLCanvasElement) => {
    if (canvas.width === 0) return 0;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return data.filter((value, index) => index % 4 === 3 && value > 0).length;
  });

test('a guest follows a talk on a smaller screen, lets go, rejoins, and stays when the presenter reconnects', async ({ browser }) => {
  const room = await openSharedRoom(browser);
  const { page: host, loseConnection } = await room.open('Ada');
  const [first, second] = await drawFrames(host);
  const { page: guest } = await room.open('Grace', PHONE);
  await expect.poll(() => elementCount(guest)).toBe(2);
  await guest.waitForTimeout(ARRIVAL_MS);
  await host.mouse.move(640, 500);
  await expect(cursors(guest)).toHaveText('Ada');
  const before = await getView(guest);

  await host.keyboard.press('Escape');
  await host.keyboard.press(`${MOD}+Enter`);
  await host.keyboard.press('Home');
  await expect(card(guest)).toContainText('Ada is presenting');
  await expectView(guest, before);
  await button(guest, 'Not now').click();
  await expect(card(guest)).not.toContainText('is presenting');
  await expectView(guest, before);

  await button(guest, 'Follow Ada').click();
  await expectFitted(guest, first);
  await expect(host.getByTestId('talk-bar')).toContainText('1');
  await host.keyboard.press('ArrowRight');
  await expectFitted(guest, second);
  await expect(cursors(guest)).toHaveCount(0);

  await loseConnection();
  await expect(host.getByTestId('talk-bar')).toBeVisible();
  await host.keyboard.press('ArrowLeft');
  await expectFitted(guest, first);
  await expect(button(guest, 'Stop following')).toBeVisible();
  await expect(guest.getByText('Ada stopped presenting')).toHaveCount(0);

  await host.keyboard.press('k');
  await host.mouse.move(500, 300);
  await host.mouse.move(700, 400, { steps: 30 });
  await expect.poll(() => countRedPixels(guest)).toBeGreaterThan(0);
  await host.keyboard.press('k');
  await expect.poll(() => countRedPixels(guest)).toBe(0);

  await drag(guest, [250, 400], [150, 300]);
  await expect(button(guest, 'Follow Ada')).toBeVisible();
  await expect(laser(guest)).toHaveCount(0);
  await button(guest, 'Follow Ada').click();
  await expectFitted(guest, first);
  await host.keyboard.press('Escape');
  await expect(guest.getByText('Ada stopped presenting')).toBeVisible();
  await expect(card(guest)).toHaveCount(0);
});

test('a latecomer lands on the frame on show, moves to a later talk, and gets the view back after it', async ({ browser }) => {
  test.slow();
  const room = await openSharedRoom(browser);
  const { page: host } = await room.open('Ada');
  const [first, second] = await drawFrames(host);
  const { page: rival } = await room.open('Linus');
  const { page: guest } = await room.open('Grace');
  await expect.poll(() => elementCount(guest)).toBe(2);
  await expect.poll(() => elementCount(rival)).toBe(2);
  const opening = await getView(guest);
  await guest.mouse.move(640, 360);
  await guest.mouse.wheel(60, 40);
  await expect.poll(async () => (await getView(guest)).x).not.toBe(opening.x);
  const before = await getView(guest);
  await rival.waitForTimeout(ARRIVAL_MS);

  await room.delayPresence(async () => {
    await host.keyboard.press(`${MOD}+Enter`);
    await host.keyboard.press('End');
    await expect(host.getByTestId('talk-bar')).toBeVisible();
    await rival.keyboard.press(`${MOD}+Enter`);
    await rival.keyboard.press('Home');
    await expect(rival.getByTestId('talk-bar')).toBeVisible();
  });
  await expect(host.getByText('Linus is presenting now')).toBeVisible();
  await expect(host.getByTestId('talk-bar')).toHaveCount(0);
  await guest.emulateMedia({ reducedMotion: 'reduce' });
  await button(guest, 'Follow').click();
  await expectFitted(guest, first);

  await guest.reload();
  await expect(button(guest, 'Stop following')).toBeVisible();
  await expectFitted(guest, first);
  await rival.keyboard.press('ArrowRight');
  await expectFitted(guest, second);

  await rival.close();
  await expect(guest.getByText('Linus stopped presenting')).toBeVisible({ timeout: 10_000 });
  await guest.reload();
  await expect(guest.getByTestId('board-toolbar')).toBeVisible();
  await expectView(guest, before);
});

test('hiding the others’ cursors is remembered, and never hides mine from them', async ({ browser }) => {
  const room = await openSharedRoom(browser);
  const { page: ada } = await room.open('Ada');
  const { page: grace } = await room.open('Grace');
  await grace.mouse.move(400, 300);
  await expect(cursors(ada)).toHaveText('Grace');

  await ada.getByRole('button', { name: '2 online' }).click();
  await ada.getByRole('menuitemradio', { name: 'Hidden' }).click();
  await expect(cursors(ada)).toHaveCount(0);
  await ada.reload();
  await expect(ada.getByText('2 online')).toBeVisible();
  await grace.mouse.move(500, 350);
  await ada.mouse.move(600, 300);
  await expect(cursors(grace)).toHaveText('Ada');
  await expect(cursors(ada)).toHaveCount(0);

  await ada.keyboard.press('Shift+V');
  await expect(cursors(ada)).toHaveText('Grace');
});

test('a crowd shows pointers without names until mine comes close, and one broken visitor harms nobody', async ({ page }) => {
  const room = await fakeLiveblocks(page);
  await page.goto(`/?room=${FAKE_ROOM}`);
  await expect(page.getByText('Just you')).toBeVisible();
  const add = (actor: number) => room.addPeer(actor, { name: `Guest ${actor}`, cursor: { x: actor * 100 - 500, y: 0 } });
  for (const actor of [2, 3, 4, 5, 6, 7]) add(actor);
  room.addPeer(8, { name: 'Broken', cursor: 'here', presenting: { frameId: 1 }, following: {}, laser: [['x']] });
  await expect(page.getByText('8 online')).toBeVisible();
  await expect(cursors(page)).toHaveCount(6);
  const names = page.getByTestId('remote-cursor').locator('[data-shown]');
  await expect(names).toHaveCount(6);
  await expect(card(page)).toHaveCount(0);

  add(9);
  await expect(page.getByText('9 online')).toBeVisible();
  await expect(names).toHaveCount(0);
  const { x, y } = (await cursors(page).first().boundingBox())!;
  await page.mouse.move(x + 10, y + 10);
  await expect(names).toHaveText('Guest 2');
});
