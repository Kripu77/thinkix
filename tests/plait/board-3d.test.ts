import type { PlaitElement, Point } from '@plait/core';
import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { findAnchor, type Anchor } from '@/features/board-3d/find-anchor';
import { getFloors } from '@/features/board-3d/floors';
import { getCorners, getSpread, getStack } from '@/features/board-3d/layout';
import { FIELD_OF_VIEW, getFittedView, getFlatView, getZoomAt, landOn, toDirection } from '@/features/board-3d/views';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { renderBoard } from './render-board';

const VIEW = { x: 0, y: 0, width: 1000, height: 800 };
const SIZE = { width: 1000, height: 800 };
const NO_TEXT = { children: [{ text: '' }] };

type Corners = [Point, Point];

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const frame = (id: string, order: string, points: Corners): PlaitElement => ({ id, type: 'frame', name: id, order, points });
const shape = (id: string, points: Corners, rest = {}): PlaitElement => ({
  id, type: 'geometry', shape: 'rectangle', angle: 0, opacity: 1, text: NO_TEXT, points, strokeWidth: 2, ...rest,
});
const arrow = (id: string, from: string | undefined, to: string | undefined, rest = {}): PlaitElement => ({
  id, type: 'arrow-line', shape: 'straight', opacity: 1, texts: [], points: [[0, 0], [90, 90]], strokeWidth: 2,
  source: { marker: 'none', boundId: from, connection: [1, 0.5] },
  target: { marker: 'arrow', boundId: to, connection: [0, 0.5] },
  ...rest,
});

async function readFloors(elements: PlaitElement[]) {
  const board = await renderBoard(elements, [withFrames]);
  return getFloors(board, VIEW);
}

it('puts each element on the floor of its frame, and lifts an arrow that joins two floors', async () => {
  const { floors, bridges } = await readFloors([
    frame('one', 'a0', [[0, 0], [300, 200]]),
    frame('two', 'a1', [[500, 0], [800, 200]]),
    shape('inside', [[20, 20], [120, 80]], { frameId: 'one' }),
    shape('hanging', [[220, 100], [360, 160]], { frameId: 'one' }),
    shape('across', [[520, 20], [620, 80]], { frameId: 'two' }),
    shape('loose', [[20, 400], [120, 460]]),
    shape('orphan', [[200, 400], [300, 460]], { frameId: 'deleted' }),
    arrow('same-floor', 'inside', 'hanging', { frameId: 'one' }),
    arrow('bridge', 'inside', 'across'),
    arrow('to-ground', 'inside', 'loose'),
    arrow('to-deleted', 'inside', 'gone', { frameId: 'one' }),
  ]);
  expect(Object.fromEntries(floors.map(({ id, items }) => [id, items.map((item) => item.id)]))).toEqual({
    ground: ['loose', 'orphan'],
    one: ['one', 'inside', 'hanging', 'same-floor', 'to-deleted'],
    two: ['two', 'across'],
  });
  expect(bridges.map(({ arrow: { id }, from, to }) => [id, from, to])).toEqual([
    ['bridge', 'one', 'two'],
    ['to-ground', 'one', 'ground'],
  ]);
  const { area } = floors.find(({ id }) => id === 'one')!;
  expect(area.x + area.width).toBeGreaterThan(360);
});

it('stands up closed shapes, and leaves boxes around others, notes, text and lines flat', async () => {
  const { floors } = await readFloors([
    shape('box', [[0, 0], [400, 300]]),
    shape('in-box', [[20, 20], [120, 80]]),
    shape('note', [[500, 0], [600, 100]], { subtype: 'stickyNote' }),
    shape('text', [[500, 200], [600, 230]], { shape: 'text' }),
    shape('brace', [[500, 300], [600, 400]], { shape: 'noteCurlyLeft' }),
    arrow('line', undefined, undefined),
  ]);
  expect(floors[0].blocks.map(({ id }) => id)).toEqual(['in-box']);
});

it('raises the smaller of two frames that overlap, and leaves frames side by side alone', async () => {
  const { floors } = await readFloors([
    frame('inner', 'a0', [[50, 50], [150, 100]]),
    frame('outer', 'a1', [[0, 0], [400, 300]]),
    frame('innermost', 'a2', [[60, 60], [90, 80]]),
    frame('beside', 'a3', [[400, 0], [700, 300]]),
  ]);
  expect(Object.fromEntries(floors.map(({ id, level }) => [id, level]))).toEqual({
    ground: 0, outer: 1, beside: 1, inner: 2, innermost: 3,
  });
});

it('stacks the frames above each other with the first on top', async () => {
  const { floors } = await readFloors([
    frame('last', 'a2', [[900, 0], [1000, 100]]),
    frame('first', 'a0', [[0, 0], [300, 200]]),
    frame('middle', 'a1', [[400, 0], [700, 200]]),
  ]);
  const offsets = getStack(floors);
  const heights = ['first', 'middle', 'last', 'ground'].map((id) => offsets.get(id)!.z);
  expect(heights).toEqual([...heights].sort((a, b) => b - a));
  expect([offsets.get('first')!.x + 150, offsets.get('last')!.x + 950]).toEqual([500, 500]);
});

function project(camera: PerspectiveCamera, point: Vector3) {
  const { x, y } = point.clone().project(camera);
  return [((x + 1) / 2) * SIZE.width, ((1 - y) / 2) * SIZE.height];
}

function createCamera({ target, distance, polar, azimuth }: ReturnType<typeof getFlatView>) {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, SIZE.width / SIZE.height, 0.1, 1e6);
  camera.position.copy(target).addScaledVector(toDirection({ polar, azimuth }), distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

it('starts from exactly what the flat board shows', () => {
  const camera = createCamera(getFlatView({ origination: [200, -50], zoom: 0.5 }, SIZE));
  const [x, y] = project(camera, new Vector3(700, 0, 350));
  expect([x, y]).toEqual([expect.closeTo(250, 1), expect.closeTo(200, 1)]);
});

it('fits every corner of the board in view, from any side', async () => {
  const { floors } = await readFloors([
    frame('one', 'a0', [[0, 0], [300, 200]]),
    frame('two', 'a1', [[4000, 900], [4300, 1200]]),
  ]);
  const corners = getCorners(floors, getSpread(floors));
  for (const azimuth of [-2, -0.5, 0, 1]) {
    const camera = createCamera(getFittedView(corners, { polar: 0.9, azimuth }, SIZE));
    const places = corners.map((corner) => project(camera, corner));
    expect(Math.min(...places.flat())).toBeGreaterThan(0);
    expect(Math.max(...places.map(([x]) => x))).toBeLessThan(SIZE.width);
    expect(Math.max(...places.map(([, y]) => y))).toBeLessThan(SIZE.height);
  }
});

const anchor = (id: string, x: number, y: number, depth = 900): Anchor => ({ id, point: [x * 2, y * 2], x, y, depth });

it.each<[string, Anchor[], string[], string | undefined]>([
  ['the selected element', [anchor('near', 500, 400), anchor('picked', 100, 100)], ['picked'], 'picked'],
  ['the nearest one, when the selection is out of view', [anchor('near', 480, 390), anchor('picked', -50, 100)], ['picked'], 'near'],
  ['the nearest one, when nothing is selected', [anchor('far', 100, 100), anchor('near', 480, 390)], [], 'near'],
  ['nothing behind the camera', [anchor('behind', 500, 400, -900)], [], undefined],
])('lands on %s', (_, items, selectedIds, expected) => {
  expect(findAnchor(items, selectedIds, SIZE)?.id).toBe(expected);
});

it.each([700, 4, 1e7])('keeps that element where it is on screen, seen from %d away', (depth) => {
  const onScreen = { x: 640, y: 210 };
  const { origination, zoom } = landOn([1200, -300], onScreen, getZoomAt(depth, SIZE));
  expect([(1200 - origination[0]) * zoom, (-300 - origination[1]) * zoom]).toEqual([
    expect.closeTo(onScreen.x), expect.closeTo(onScreen.y),
  ]);
});
