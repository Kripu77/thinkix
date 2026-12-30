import { expect, it, vi } from 'vitest';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import {
  createBoard,
  KEY_TO_ELEMENT_MAP,
  RectangleClient,
  Transforms,
  withHistory,
  type PlaitBoard,
  type PlaitElement,
} from '@plait/core';
import { withDraw } from '@plait/draw';
import { DrawingParser } from 'thinkix-dsl';
import { layoutDrawing } from '@thinkix/board-tools/drawing/layout';
import { executeRun } from '@/features/agent/tools/run-tool';
import { runElk } from '@/features/agent/drawing/elk';
import { findFaults } from '../__utils__/diagram-faults';

const elk = vi.hoisted(() => ({ beforeLayout: () => {} }));

vi.mock('@/features/agent/drawing/elk', () => {
  const engine = new ELK();
  return {
    runElk: (graph: ElkNode) => {
      elk.beforeLayout();
      return engine.layout(graph);
    },
  };
});

vi.stubGlobal('localStorage', { getItem: () => null });

const RIDES = `flow down
  title: Ride sharing
  rider: Rider app {pill}
  driver: Driver app {pill}
  group core: Core services
    gateway: API gateway {hexagon}
    group data: Data
      trips: Trips {database}
      ok: Paid? {diamond}
    payments: Payments
  push: Push provider {cloud}
  spare: Not joined to anything
  rider -> gateway: Request ride
  driver -> gateway: Location
  gateway -> payments: Charge
  gateway -> trips: Save
  trips -> ok
  ok -> push: Yes
  push --> rider: Driver is coming
`;

function createTestBoard(elements: PlaitElement[]): PlaitBoard {
  const board = withDraw(withHistory(createBoard(elements, {})));
  KEY_TO_ELEMENT_MAP.set(board, new Map(elements.map((element) => [element.id, element])));
  return board;
}

async function draw(...drawings: string[]): Promise<PlaitBoard> {
  const board = createTestBoard([]);
  const elements: PlaitElement[] = [];
  for (const [index, source] of drawings.entries()) {
    const parser = new DrawingParser();
    parser.read(source, true);
    const idOf = (key: string) => (index === 0 ? '' : `${index}-`) + key.split('/').slice(1).join('/');
    const placed = await layoutDrawing(board, parser.blocks, [index * 3000, 0], idOf, runElk);
    elements.push(...placed.map(({ element }) => ({ ...element, ...('fill' in element && { fill: '#12ab9f' }) })));
  }
  return createTestBoard(elements);
}

const box = (id: string, [x, y]: [number, number], [width, height] = [100, 50], extra = {}) =>
  ({
    id,
    type: 'geometry',
    shape: 'rectangle',
    points: [[x, y], [x + width, y + height]],
    text: { children: [{ text: id }] },
    ...extra,
  }) as PlaitElement;

const arrow = (from: string, to: string) =>
  ({
    id: `${from}-${to}`,
    type: 'arrow-line',
    shape: 'straight',
    points: [[0, 0], [1, 1]],
    source: { boundId: from, connection: [1, 0.5], marker: 'none' },
    target: { boundId: to, connection: [0, 0.5], marker: 'arrow' },
    texts: [],
  }) as unknown as PlaitElement;

const run = (board: PlaitBoard, command: string) => executeRun(command, { board, currentBoardId: 'b', currentBoardName: 'B' });
const find = (board: PlaitBoard, id: string) => board.children.find((element) => element.id === id)!;
const rectOf = (board: PlaitBoard, id: string) => RectangleClient.getRectangleByPoints(find(board, id).points!);
const orderOf = (text = '') => text.split(': ').at(-1)!.split(' | ');
const withoutPlace = (elements: PlaitElement[]) =>
  elements.map((element) => ({
    ...element,
    points: null,
    ...(element.type === 'arrow-line' && {
      shape: null,
      source: { ...element.source, connection: null },
      target: { ...element.target, connection: null },
      texts: element.texts.map((label: object) => ({ ...label, position: null })),
    }),
  }));

it.each(['right', 'down', 'right rider driver / gateway / push', 'down push / core/frame / rider driver'])(
  'arranges the same elements without a fault, as one step to undo: %s',
  async (how) => {
    const board = await draw(RIDES);
    const before = board.children;
    const { exitCode } = await run(board, `arrange ${how}`);

    expect(exitCode).toBe(0);
    expect(board.children).not.toEqual(before);
    expect(withoutPlace(board.children)).toEqual(withoutPlace(before));
    expect(findFaults(board)).toEqual([]);
    for (const [inner, frame] of [['data/frame', 'core/frame'], ['trips', 'data/frame'], ['data/title', 'data/frame'], ['core/title', 'core/frame']]) {
      expect(RectangleClient.isHit(rectOf(board, inner), rectOf(board, frame))).toBe(true);
      expect(RectangleClient.getBoundingRectangle([rectOf(board, inner), rectOf(board, frame)])).toEqual(rectOf(board, frame));
    }

    await Promise.resolve();
    board.undo();
    expect(board.children).toEqual(before);
  },
);

it('says where everything ended up', async () => {
  const chain = [box('d', [0, 0]), box('c', [200, 0]), box('b', [400, 0]), box('a', [600, 0]), arrow('a', 'b'), arrow('b', 'c'), arrow('b', 'd')];
  const board = createTestBoard(chain);
  const { text, summary } = await run(board, 'arrange down');

  expect(orderOf(text)).toEqual(['a', 'b', 'd', 'c']);
  expect(rectOf(board, 'a').y).toBeLessThan(rectOf(board, 'b').y);
  expect(summary).toBe('Changed the layout');
});

it('puts what is named first on the left, though the arrows run the other way', async () => {
  const board = createTestBoard([box('a', [0, 0]), box('b', [0, 200]), box('c', [0, 400]), arrow('a', 'b'), arrow('b', 'c')]);
  const { text } = await run(board, 'arrange right c / a b');

  expect(orderOf(text)[0]).toBe('c');
  expect([find(board, 'b-c').source.connection[0], find(board, 'b-c').target.connection[0]]).toEqual([0, 1]);
  expect(findFaults(board)).toEqual([]);
});

it('goes to free space instead of landing on a neighbour, and leaves that where it is', async () => {
  const neighbour = box('neighbour', [0, 90], [400, 300]);
  const board = createTestBoard([box('a', [0, 0]), box('b', [200, 0]), box('c', [400, 0]), neighbour, arrow('a', 'b'), arrow('b', 'c')]);
  await run(board, 'arrange down a');

  expect(find(board, 'neighbour')).toBe(neighbour);
  for (const id of ['a', 'b', 'c']) expect(RectangleClient.isHit(rectOf(board, id), rectOf(board, 'neighbour'))).toBe(false);
});

it('keeps the size of a box made larger by hand', async () => {
  const board = createTestBoard([box('a', [0, 0]), box('b', [300, 0], [340, 180]), arrow('a', 'b')]);
  await run(board, 'arrange down');
  expect(rectOf(board, 'b')).toMatchObject({ width: 340, height: 180 });
});

it('leaves out what someone deleted while it was working', async () => {
  const board = await draw(RIDES);
  elk.beforeLayout = () => Transforms.removeNode(board, [board.children.findIndex(({ id }) => id === 'push')]);
  const { exitCode } = await run(board, 'arrange right');
  elk.beforeLayout = () => {};

  expect(exitCode).toBe(0);
  expect(find(board, 'push')).toBeUndefined();
});

it('arranges the one diagram that is named, and asks which when there are two', async () => {
  const board = await draw(RIDES, 'flow right\n  x: First\n  y: Second\n  x -> y\n');
  const before = board.children;
  const { exitCode, text } = await run(board, 'arrange down');
  expect(exitCode).toBe(1);
  expect(text).toContain('more than one diagram');
  expect(board.children).toBe(before);

  await run(board, 'arrange down 1-x');
  expect(rectOf(board, '1-y').y).toBeGreaterThan(rectOf(board, '1-x').y);
  expect(find(board, 'gateway')).toBe(before.find(({ id }) => id === 'gateway'));
});

const frame = (id: string, [x, y]: [number, number], [width, height]: [number, number]) =>
  ({ id, type: 'frame', name: id, order: 'a0', points: [[x, y], [x + width, y + height]] }) as PlaitElement;
const inFrame = (frameId: string, elements: PlaitElement[]) => elements.map((element) => ({ ...element, frameId }));
const chain = (prefix: string, x: number, y = 100) => {
  const [a, b, c] = ['1', '2', '3'].map((end) => prefix + end);
  return [box(a, [x, y]), box(b, [x + 200, y]), box(c, [x + 400, y]), arrow(a, b), arrow(b, c)];
};

it.each([
  ['a frame by its id', 'arrange down slide'],
  ['a box in a frame', 'arrange down a1'],
])('arranges inside the frame when given %s', async (_, command) => {
  const others = [frame('next', [700, 0], [600, 400]), ...inFrame('next', chain('b', 750))];
  const slide = [box('title', [50, 20], [100, 30], { shape: 'text' }), ...chain('a', 50), box('note', [50, 180], [500, 40])];
  const board = createTestBoard([frame('slide', [0, 0], [600, 240]), ...inFrame('slide', slide), ...others]);
  const before = board.children;
  const { exitCode } = await run(board, command);

  expect(exitCode).toBe(0);
  expect(rectOf(board, 'a3').y).toBeGreaterThan(rectOf(board, 'a1').y);
  expect(board.children.filter(({ frameId }) => frameId === 'slide').map(({ id }) => id)).toEqual(slide.map(({ id }) => id));
  const rects = ['title', 'note', 'a1', 'a2', 'a3'].map((id) => rectOf(board, id));
  expect(RectangleClient.getBoundingRectangle([rectOf(board, 'slide'), ...rects])).toEqual(rectOf(board, 'slide'));
  for (const rect of rects.slice(2)) expect(RectangleClient.isHit(rect, rectOf(board, 'note'))).toBe(false);
  expect(RectangleClient.isHit(rectOf(board, 'slide'), rectOf(board, 'next'))).toBe(false);
  for (const { id } of others) expect(find(board, id)).toBe(before.find((element) => element.id === id));

  await Promise.resolve();
  board.undo();
  expect(board.children).toEqual(before);
});

it('fits a frame that is too small to what it holds now, not to where that was', async () => {
  const board = createTestBoard([frame('slide', [0, 60], [600, 130]), ...inFrame('slide', chain('a', 50))]);
  await run(board, 'arrange down');
  const { x, y, width, height } = RectangleClient.getBoundingRectangle(['a1', 'a2', 'a3'].map((id) => rectOf(board, id)));
  expect(rectOf(board, 'slide')).toEqual({ x: x - 40, y: y - 40, width: width + 80, height: height + 80 });
});

it('leaves a frame as it is while the diagram still fits', async () => {
  const slide = frame('slide', [0, 0], [1600, 900]);
  const board = createTestBoard([slide, ...inFrame('slide', chain('a', 50))]);
  await run(board, 'arrange down slide');
  expect(rectOf(board, 'a3').y).toBeGreaterThan(rectOf(board, 'a1').y);
  expect(find(board, 'slide')).toBe(slide);
});

it.each([
  ['a group elsewhere', [...chain('a', -50, -20), { id: 'pair', type: 'group' }]],
  [
    'an arrow that leaves its frame',
    [frame('slide', [-90, -60], [600, 130]), ...inFrame('slide', chain('a', -50, -20)), box('far', [-3000, 0]), { ...arrow('a3', 'far'), points: [[450, 5], [-3000, 5]] }],
  ],
])('stays in place beside %s', async (_, elements) => {
  const board = createTestBoard(elements as PlaitElement[]);
  await run(board, 'arrange down a1');
  expect(rectOf(board, 'a3').y).toBeGreaterThan(rectOf(board, 'a1').y);
  expect(rectOf(board, 'a1').x).toBeLessThan(100);
});

const twoFrames = ['one', 'two'].flatMap((id, index) => [
  frame(id, [index * 700, 0], [600, 400]),
  ...inFrame(id, chain(id, index * 700 + 50)),
]);

const joined = [box('a', [0, 0]), box('b', [300, 0]), { ...arrow('a', 'b'), points: [[100, 25], [300, 25]] }];
const sticky = (id: string, x: number) => box(id, [x, 0], [160, 160], { subtype: 'sticky' });

it.each([
  ['one box', [box('a', [0, 0])], 'right a', 0, 'Arranged 1 box:'],
  ['sticky notes that no arrow joins', [sticky('a', 0), sticky('b', 40)], 'right a / b', 0, 'Arranged 2 boxes'],
  ['nothing joined and nothing named', [box('a', [0, 0])], 'right', 1, 'nothing here is joined by arrows'],
  ['a missing id', [box('a', [0, 0])], 'right a / gone', 1, 'gone: No such element'],
  ['no direction', [box('a', [0, 0])], 'a', 1, 'say right or down first'],
  ['a mind map', [{ id: 'm', type: 'mindmap', points: [[0, 0]], children: [], data: { topic: { children: [{ text: 'm' }] } } }], 'right m', 1, 'mind maps'],
  ['two frames', twoFrames, 'right one / two', 1, 'one frame at a time'],
  ['boxes in different frames', twoFrames, 'right one1 / two1', 1, 'one frame at a time'],
  ['frames side by side and nothing named', twoFrames, 'down', 1, 'more than one diagram'],
  ['a frame without arrows', [frame('empty', [0, 0], [600, 400])], 'down empty', 1, 'nothing here is joined by arrows'],
  ['a mark at the end of an arrow', [...joined, box('mark', [105, 15], [10, 20])], 'down', 1, 'loose lines like mark'],
  ['a line that joins nothing', [...joined, { ...arrow('a', 'b'), id: 'loose', source: {}, target: {}, points: [[150, 25], [250, 25]] }], 'down', 1, 'loose lines like loose'],
])('answers for %s', async (_, elements, words, exitCode, said) => {
  const board = createTestBoard(elements as PlaitElement[]);
  const output = await run(board, `arrange ${words}`);
  expect(output.text).toContain(said);
  expect(output.exitCode).toBe(exitCode);
  if (exitCode) expect(board.children).toBe(elements);
});
