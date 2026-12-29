import { act, fireEvent } from '@testing-library/react';
import {
  BoardTransforms,
  PlaitBoard,
  PlaitGroupElement,
  PlaitHistoryBoard,
  Transforms,
  cacheSelectedElements,
  deleteFragment,
  duplicateElements,
  getSelectedElements,
  getViewBox,
  type PlaitElement,
  type Point,
} from '@plait/core';
import type { Frame } from '@thinkix/frames';
import { beforeEach, expect, it, vi } from 'vitest';
import { withScribble } from '@/features/board/plugins/scribble';
import { editFrameName } from '@/features/frames/plugin/frame-component';
import { renameFrame } from '@/features/frames/plugin/rename-frame';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { FRAME_POINTER } from '@/shared/constants';
import { renderBoard } from './render-board';

const frame = (id: string, [x, y]: Point, order = 'a0'): PlaitElement => ({
  id,
  type: 'frame',
  name: id,
  order,
  points: [[x, y], [x + 300, y + 200]],
});

const stroke = (id: string, [x, y]: Point, frameId?: string): PlaitElement => ({
  id,
  type: 'scribble',
  shape: 'ink',
  points: [[x, y], [x + 50, y], [x + 50, y + 50]],
  ...(frameId && { frameId }),
});

async function render(elements: PlaitElement[]): Promise<PlaitBoard> {
  const board = await renderBoard(elements, [withScribble, withFrames]);
  // Scrolled so that a place on the screen is the same place on the board.
  PlaitBoard.getHost(board).getBoundingClientRect = () => {
    const { x, y } = getViewBox(board);
    return new DOMRect(x, y, 2000, 1500);
  };
  return board;
}

const undo = (board: PlaitBoard) => act(async () => board.undo());
const steps = (board: PlaitBoard) => board.history.undos.length;

function find(board: PlaitBoard, id: string): PlaitElement {
  const element = board.children.find((child) => child.id === id);
  if (!element) throw new Error(`No ${id} on the board`);
  return element;
}

const point = (board: PlaitBoard, type: string, [x, y]: Point) =>
  act(async () => {
    const event = new PointerEvent(type, { clientX: x, clientY: y, buttons: 1, pointerId: 1, pointerType: 'mouse', bubbles: true });
    fireEvent(PlaitBoard.getHost(board), Object.assign(event, { x, y }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });

async function drag(board: PlaitBoard, ...path: Point[]) {
  await point(board, 'pointerdown', path[0]);
  for (const place of path) await point(board, 'pointermove', place);
  await point(board, 'pointerup', path[path.length - 1]);
}

beforeEach(() => {
  // happy-dom has no storage and no layout.
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 2000, 1500));
});

it('joins a dropped item to the frame, in the same undo step as the move', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [600, 100])]);
  await drag(board, [625, 100], [400, 130], [225, 150]);

  expect(find(board, 'a')).toMatchObject({ frameId: 'f', points: [[200, 150], [250, 150], [250, 200]] });
  expect(steps(board)).toBe(1);

  await undo(board);
  expect(find(board, 'a')).toEqual(stroke('a', [600, 100]));
});

it('frees an item that is dragged out', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [200, 150], 'f')]);
  await drag(board, [225, 150], [700, 170]);
  expect(find(board, 'a').frameId).toBeUndefined();
});

it('frees an item as soon as it is out, because the board is saved during the drag as well', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [200, 150], 'f')]);
  await point(board, 'pointerdown', [225, 150]);
  await point(board, 'pointermove', [700, 170]);
  expect(find(board, 'a').frameId).toBeUndefined();

  await point(board, 'pointermove', [230, 160]);
  await point(board, 'pointerup', [230, 160]);
  expect(find(board, 'a').frameId).toBe('f');
  expect(steps(board)).toBe(1);
});

it('leaves an item alone that someone else takes out of a frame while it moves', async () => {
  const board = await render([frame('f', [100, 100]), stroke('taken', [150, 150], 'f'), stroke('kept', [300, 150], 'f')]);
  await point(board, 'pointerdown', [250, 100]);
  await point(board, 'pointermove', [500, 100]);

  const taken = stroke('taken', [150, 800]);
  await act(async () => {
    const index = board.children.findIndex(({ id }) => id === 'taken');
    PlaitHistoryBoard.withoutSaving(board, () =>
      Transforms.setNode(board, { points: taken.points, frameId: undefined }, [index]),
    );
  });
  await point(board, 'pointermove', [850, 100]);
  await point(board, 'pointerup', [850, 100]);

  expect(find(board, 'taken').points).toEqual(taken.points);
  expect(find(board, 'kept').points?.[0]).toEqual([900, 150]);
});

it.each([
  ['joins', [390, 150], 'f'],
  ['leaves', [900, 150], undefined],
])('a new group %s the frame as a whole, and its items settle on their own once it is taken apart', async (_, place, frameId) => {
  const board = await render([frame('f', [100, 100]), stroke('in', [250, 150], 'f'), stroke('out', place as Point)]);
  const select = () => cacheSelectedElements(board, [find(board, 'in'), find(board, 'out')]);
  await act(async () => {
    select();
    Transforms.addGroup(board);
  });
  expect([find(board, 'in').frameId, find(board, 'out').frameId]).toEqual([frameId, frameId]);
  expect(steps(board)).toBe(1);

  await act(async () => {
    select();
    Transforms.removeGroup(board);
  });
  expect([find(board, 'in').frameId, find(board, 'out').frameId]).toEqual(['f', undefined]);
});

it('moves a frame with its contents and never collects what it passes over', async () => {
  const board = await render([frame('f', [100, 100]), stroke('in', [150, 150], 'f'), stroke('loose', [700, 150])]);
  await drag(board, [250, 100], [500, 100], [850, 100]);

  expect(find(board, 'f').points).toEqual([[700, 100], [1000, 300]]);
  expect(find(board, 'in')).toMatchObject({ frameId: 'f', points: [[750, 150], [800, 150], [800, 200]] });
  expect(find(board, 'loose')).toEqual(stroke('loose', [700, 150]));
  expect(steps(board)).toBe(1);
});

it('leaves the inside of a selected frame free', async () => {
  const board = await render([frame('f', [100, 100])]);
  await point(board, 'pointerdown', [250, 100]);
  await point(board, 'pointerup', [250, 100]);
  expect(getSelectedElements(board)).toHaveLength(1);

  await drag(board, [250, 200], [350, 250]);
  expect(find(board, 'f').points).toEqual([[100, 100], [400, 300]]);
});

it('keeps the contents of a deleted frame, and undo puts them back in it', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [150, 150], 'f')]);
  await act(async () => {
    cacheSelectedElements(board, [find(board, 'f')]);
    deleteFragment(board);
  });
  expect(board.children.map(({ id }) => id)).toEqual(['a']);

  await undo(board);
  expect(board.children).toEqual([frame('f', [100, 100]), stroke('a', [150, 150], 'f')]);
});

it('points the contents of a copied frame at the copy', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [150, 150], 'f')]);
  await act(async () => duplicateElements(board, [find(board, 'f')], [1000, 100]));

  const [, copy, , item] = board.children;
  expect(copy).toMatchObject({ type: 'frame', name: 'f copy', points: [[1000, 100], [1300, 300]] });
  expect(item).toMatchObject({ frameId: copy.id, points: [[1050, 150], [1100, 150], [1100, 200]] });
  expect(steps(board)).toBe(1);
});

it('puts the copies of grouped strokes in a group of their own', async () => {
  const grouped = (id: string, at: Point) => ({ ...stroke(id, at, 'f'), groupId: 'g' });
  const board = await render([
    frame('f', [100, 100]),
    grouped('a', [150, 150]),
    grouped('b', [250, 150]),
    { id: 'g', type: 'group' },
  ]);
  await act(async () => {
    duplicateElements(board, [find(board, 'f')], [1000, 100]);
    // Plait selects the copies in a timeout.
    await new Promise((resolve) => setTimeout(resolve));
  });

  const [original, copy] = board.children.filter(PlaitGroupElement.isGroup);
  expect(original.id).toBe('g');
  expect(board.children.filter(({ groupId }) => groupId === 'g')).toHaveLength(2);
  expect(board.children.filter(({ groupId }) => groupId === copy.id)).toHaveLength(2);
});

it('draws a frame around loose items in one undo step', async () => {
  const board = await render([stroke('a', [150, 150]), stroke('far', [900, 900])]);
  await act(async () => BoardTransforms.updatePointerType(board, FRAME_POINTER));
  await drag(board, [100, 100], [500, 400]);

  const [drawn] = board.children;
  expect(drawn).toMatchObject({ type: 'frame', points: [[100, 100], [500, 400]] });
  expect([find(board, 'a').frameId, find(board, 'far').frameId]).toEqual([drawn.id, undefined]);
  expect(steps(board)).toBe(1);
});

it('puts a new item in the frame it is drawn in, and a frame behind everything', async () => {
  const board = await render([frame('f', [100, 100]), stroke('a', [600, 600])]);
  await act(async () => {
    Transforms.insertNode(board, stroke('new', [150, 150]), [0]);
    Transforms.insertNode(board, frame('g', [500, 500], 'a1'), [board.children.length]);
  });
  expect(board.children.map(({ id }) => id)).toEqual(['f', 'g', 'new', 'a']);
  expect(find(board, 'new').frameId).toBe('f');
});

it('ignores an empty name, and renames in one undo step', async () => {
  const board = await render([frame('f', [100, 100])]);
  await act(async () => renameFrame(board, 'f', { value: '  ', defaultValue: 'f' }));
  expect(steps(board)).toBe(0);
  await act(async () => renameFrame(board, 'f', { value: ' Plan ', defaultValue: 'f' }));
  expect(find(board, 'f').name).toBe('Plan');
  await undo(board);
  expect(find(board, 'f').name).toBe('f');
});

it('keeps the name someone else gave a frame while its name was open and left alone', async () => {
  const board = await render([frame('f', [100, 100])]);
  editFrameName(find(board, 'f') as Frame);
  const field = document.querySelector<HTMLInputElement>('[aria-label="Frame name"]');
  await act(async () => Transforms.setNode(board, { name: 'Theirs' }, [0]));
  await act(async () => field?.blur());
  expect(find(board, 'f').name).toBe('Theirs');
});

it('stays usable with a broken frame and an item in a frame that is gone', async () => {
  const broken: PlaitElement = { id: 'broken', type: 'frame', points: [[0, 0], [10, 10]] };
  const board = await render([broken, frame('f', [100, 100]), stroke('a', [600, 100], 'gone')]);
  await drag(board, [625, 100], [225, 150]);
  expect(find(board, 'a').frameId).toBe('f');
});
