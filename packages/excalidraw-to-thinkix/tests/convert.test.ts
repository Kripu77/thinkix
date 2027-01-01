import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { CustomText, ParagraphElement } from '@plait/common';
import { RectangleClient, type PlaitElement } from '@plait/core';
import { getLink, getWords, isFrame } from '@thinkix/plait-utils';
import { PLAIN_FONT } from '@thinkix/shared';
import { expect, it } from 'vitest';
import { convertExcalidraw, type Measure } from '../src';

const measure: Measure = (text, width = Infinity) => {
  const size = Number((text.children[0] as CustomText)['font-size']);
  const lines = getWords(text).split('\n').map((line) => line.length * size * 0.5);
  const count = lines.reduce((total, line) => total + Math.max(1, Math.ceil(line / width)), 0);
  return { width: Math.min(width, Math.max(...lines)), height: count * size * 1.5 };
};

const readFile = (name: string) => JSON.parse(readFileSync(path.join(__dirname, 'drawings', `${name}.excalidraw`), 'utf8'));
const convertFile = (name: string) => convertExcalidraw(readFile(name), measure);
const convertItems = (...elements: object[]) => convertExcalidraw({ elements }, measure);

const box = { id: 'box', type: 'rectangle', x: 0, y: 0, width: 100, height: 60 };
const label = { id: 'label', type: 'text', x: 0, y: 0, width: 90, height: 25, text: 'Hi', fontSize: 20, containerId: 'box', verticalAlign: 'middle' };
const arrow = { id: 'arrow', type: 'arrow', x: 0, y: 0, width: 50, height: 0, points: [[0, 0], [50, 0]] };

const wordsOf = ({ text }: PlaitElement) => getWords(text as ParagraphElement);
const findByWords = (elements: PlaitElement[], words: string) =>
  elements.find((element) => element.text && wordsOf(element).startsWith(words))!;

it('keeps shapes, their words, styles and links', async () => {
  const { elements, changes } = await convertFile('shapes');
  expect(findByWords(elements, 'Plan')).toMatchObject({ shape: 'roundRectangle', strokeColor: '#000000', fill: 'none' });
  expect(findByWords(elements, 'Invite')).toMatchObject({ shape: 'rectangle', fill: '#a5d8ff', fillStyle: 'hachure' });
  expect(findByWords(elements, 'Tilted')).toMatchObject({ strokeStyle: 'dotted', angle: expect.closeTo(0.6435, 4) });
  expect(elements.find(({ strokeColor }) => strokeColor === 'rgba(0, 0, 0, 0.5)')).toMatchObject({ fill: 'rgba(255, 201, 201, 0.5)' });
  expect(findByWords(elements, 'Top left').text.align).toBe('left');
  expect(findByWords(elements, 'Plain').text.children[0]['font-family']).toBe(PLAIN_FONT);
  expect(getLink(findByWords(elements, 'Guest'))?.url).toBe('https://example.com/guests');
  expect(changes).toContain('1 text at the top or bottom of its shape is now in the middle');
  expect(changes).toContain('1 sticky note lost its date');
});

it('attaches arrows at both ends and keeps their labels', async () => {
  const { elements, changes } = await convertFile('arrows');
  const [order, pay, pack] = ['Order', 'Pay', 'Pack'].map((words) => findByWords(elements, words).id);
  const lines = elements.filter(({ type }) => type === 'arrow-line');
  const between = (from: string, to: string) => lines.find(({ source, target }) => source.boundId === from && target.boundId === to);
  expect(between(order, pay)).toMatchObject({ source: { connection: [1, expect.closeTo(0.5, 3)] }, target: { connection: [0, expect.closeTo(0.5, 3)] } });
  expect(getWords(between(pay, pack)!.texts[0].text)).toBe('by card');
  expect(lines.map(({ shape }) => shape)).toEqual(expect.arrayContaining(['straight', 'curve', 'elbow']));
  expect(elements.find(({ type }) => type === 'vector-line')).toMatchObject({ fill: '#ffec99' });
  expect(changes).toEqual(expect.arrayContaining(['1 scribbled fill is now solid', '4 arrowheads are now plain ones']));
});

it('keeps pen strokes where they were, back to front', async () => {
  const items: { x: number; y: number; points: number[][] }[] = readFile('sketch').elements;
  const { elements: strokes } = await convertFile('sketch');
  expect(strokes.map(({ points }) => points![0])).toEqual(items.map(({ x, y, points: [[dx, dy]] }) => [x + dx, y + dy]));
});

it('nests groups from the inside out and keeps frames with their members', async () => {
  const { elements, changes } = await convertFile('frames');
  const [morning, evening] = elements.filter(isFrame);
  expect([morning.name, evening.name]).toEqual(['Morning', 'Evening']);
  const [wake, run] = ['Wake up', 'Run'].map((words) => findByWords(elements, words));
  expect(elements.find(({ id }) => id === wake.groupId)).toMatchObject({ type: 'group', groupId: run.groupId });
  expect(findByWords(elements, 'Locked').groupId).toBeUndefined();
  expect(wake.frameId).toBe(morning.id);
  expect(elements.find(({ video }) => video)).toMatchObject({ type: 'image', video: { id: 'abcdefghijk' } });
  expect(changes).toEqual(
    expect.arrayContaining(['1 locked item can now be moved', '1 item now shows past the edge of its frame', '1 web page is now a link']),
  );
});

it('turns a line around its own middle', async () => {
  const { elements } = await convertItems({ ...arrow, x: 10, y: 20, angle: Math.PI / 2 });
  expect(elements[0].points!.flat()).toEqual([35, -5, 35, 45].map((value) => expect.closeTo(value, 6)));
});

it('attaches an arrow to the turned side of a turned box', async () => {
  const turned = { ...box, height: 100, angle: Math.PI / 2 };
  const { elements } = await convertItems(turned, { ...arrow, x: 104, y: 50, startBinding: { elementId: 'box' } });
  expect(elements[1].source.connection).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0, 6)]);
});

it('makes words smaller until they fit, and says so', async () => {
  const { elements, changes } = await convertItems({ ...box, height: 30 }, { ...label, text: 'Several words here', originalText: 'Several words here' });
  const { text, points } = elements[0];
  expect(measure(text as ParagraphElement, 84).height).toBeLessThanOrEqual(RectangleClient.getRectangleByPoints(points!).height * 1.2);
  expect(changes).toEqual(['1 text is now smaller']);
});

it('fades default ink the way the board does, so it still turns light on a dark board', async () => {
  const { elements } = await convertItems({ ...box, opacity: 40 }, { ...label, opacity: 40, strokeColor: '#1e1e1e' });
  expect(elements[0]).toMatchObject({ strokeColor: 'rgba(0, 0, 0, 0.4)', text: { children: [{ color: 'rgba(0, 0, 0, 0.4)' }] } });
});

it('reads the way older files were written', async () => {
  const { elements, changes } = await convertItems(
    { ...box, strokeSharpness: 'round', angle: null, groupIds: null, locked: null },
    { ...label, containerId: null, fontSize: undefined, font: '36px Virgil' },
    { ...arrow, type: 'draw' },
    arrow,
  );
  expect(elements.map(({ shape }) => shape)).toEqual(['roundRectangle', 'text', 'straight', 'straight']);
  expect(elements[1].text.children[0]['font-size']).toBe('36');
  expect(elements.slice(2).map(({ target }) => target.marker)).toEqual(['none', 'open-triangle']);
  expect(changes).toEqual([]);
});

it('counts what it cannot draw and keeps the rest', async () => {
  const loop = { ...arrow, id: 'loop', type: 'line', points: [[0, 0], [50, 0], [50, 50], [0, 0]] };
  const { elements, changes } = await convertItems(
    { ...box, height: 0 },
    { ...arrow, points: [[0, 0]] },
    { ...box, id: 'frame', type: 'frame' },
    { ...box, id: 'frame', type: 'frame' },
    loop,
    { ...label, containerId: 'loop' },
  );
  expect(elements.map(({ type }) => type)).toEqual(['frame', 'vector-line', 'geometry']);
  expect(changes).toEqual(['3 items could not be drawn, so they were left out']);
});

it('names a font, corners and fading it cannot keep', async () => {
  const video = { ...box, id: 'video', type: 'embeddable', link: 'https://youtu.be/abcdefghijk', opacity: 20 };
  const picture = { ...box, id: 'picture', type: 'image', fileId: 'dot', roundness: { type: 3 } };
  const files = { dot: { dataURL: 'data:image/png;base64,AAAA' }, bad: null };
  const { changes } = await convertExcalidraw({ elements: [{ ...label, fontFamily: 7 }, video, picture], files, appState: null }, measure);
  expect(changes).toEqual([
    '1 faded video is now solid',
    '1 picture now has square corners',
    '1 text is now in a plainer font',
  ]);
});

it('is sketchy when most of its shapes and lines are', async () => {
  const clean = { ...box, roughness: 0 };
  const isSketchy = async (...items: object[]) => (await convertItems(...items)).isSketchy;
  expect(await isSketchy(box, arrow, clean)).toBe(true);
  expect(await isSketchy(box, clean, clean, { ...label, containerId: null })).toBe(false);
  expect(await isSketchy({ ...label, containerId: null })).toBe(false);
});

it('names the diamonds whose corners look different', async () => {
  const listChanges = async (...items: object[]) => (await convertItems(...items)).changes;
  const sharp = { ...box, type: 'diamond' };
  const rounded = { ...sharp, id: 'rounded', roundness: { type: 2 } };
  expect(await listChanges(sharp, rounded)).toEqual(['1 sharp diamond now has soft corners']);
  expect(await listChanges({ ...sharp, roughness: 0 }, { ...rounded, roughness: 0 })).toEqual(['1 rounded diamond now has sharp corners']);
  const clean = [sharp, rounded].map((item) => ({ ...item, roughness: 0 }));
  expect((await convertExcalidraw({ elements: clean }, measure, true)).changes).toEqual(['1 sharp diamond now has soft corners']);
});

it('leaves out deleted items and names what it could not bring along', async () => {
  const picture = { ...box, id: 'picture', type: 'image', fileId: 'far' };
  const data = {
    elements: [{ ...box, isDeleted: true, x: null }, { type: 'hologram' }, picture, { ...arrow, link: 'nowhere' }],
    files: { far: { dataURL: 'https://example.com/spy.png' } },
  };
  const { elements, changes } = await convertExcalidraw(data, measure);
  expect(elements.map(({ type }) => type)).toEqual(['arrow-line']);
  expect(changes).toEqual([
    '1 picture could not be added',
    '1 link could not be kept',
    '1 item is a kind we do not know, so it was left out',
  ]);
});

it.each([
  ['an item without a place', { ...box, x: undefined }, 'damaged'],
  ['an item too far away to draw', { ...box, x: 1e300 }, 'damaged'],
  ['a link that runs code', { ...box, link: 'java\nscript:alert(1)' }, 'unsafe link'],
])('refuses %s', async (_, item, reason) => {
  await expect(convertItems(item)).rejects.toThrow(reason);
});

it('says nothing when nothing changed', async () => {
  const { changes } = await convertItems(box, label, { ...arrow, endArrowhead: 'arrow' });
  expect(changes).toEqual([]);
});
