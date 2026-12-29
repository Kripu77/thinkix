import { describe, expect, it } from 'vitest';
import { createBoard, type PlaitElement, type Point, type RectangleClient } from '@plait/core';
import {
  findFrameFor,
  framesFirst,
  getMembers,
  isFrame,
  moveFrame,
  settleFrame,
  sortFrames,
  type Frame,
} from '../lib/frames';

const frame = (id: string, order = 'a0', points: [Point, Point] = [[0, 0], [100, 100]]): Frame => ({
  id,
  type: 'frame',
  name: id,
  order,
  points,
});
const shape = (id: string, frameId?: string) => ({ id, type: 'geometry', frameId }) as PlaitElement;
const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe('membership', () => {
  const large = frame('large', 'a0', [[0, 0], [400, 400]]);
  const small = frame('small', 'a1', [[200, 200], [100, 100]]);

  it.each([
    ['the smallest frame around its centre', { x: 120, y: 120, width: 20, height: 20 }, 'small'],
    ['the frame around its centre, even when it sticks out', { x: 390, y: 0, width: 20, height: 20 }, 'large'],
    ['no frame when only its edge is inside', { x: 390, y: 0, width: 30, height: 20 }, undefined],
  ])('puts an item in %s', (_, rect, expected) => {
    expect(findFrameFor(shape('a'), rect, [large, small])?.id).toBe(expected);
  });

  it('never puts a frame in a frame', () => {
    expect(findFrameFor(small, { x: 100, y: 100, width: 100, height: 100 }, [large])).toBeUndefined();
    expect(getMembers([{ ...small, frameId: 'large' }, shape('a', 'large')], [large])).toHaveLength(1);
  });
});

function boardOf(children: PlaitElement[], rect: RectangleClient | null = null) {
  const board = createBoard(children);
  board.getRectangle = () => rect;
  return board;
}

describe('settling members after a frame is drawn or resized', () => {
  const resized = frame('f', 'a0', [[0, 0], [100, 100]]);
  const inside = { x: 90, y: 40, width: 16, height: 20 };
  const outside = { x: 95, y: 40, width: 16, height: 20 };

  it.each([
    ['a loose item inside joins', shape('a'), inside, 'f'],
    ['a loose item outside stays loose', shape('a'), outside, undefined],
    ['a member inside stays', shape('a', 'f'), inside, 'f'],
    ['a member outside is freed', shape('a', 'f'), outside, undefined],
    ['a member of another frame stays there', shape('a', 'other'), inside, 'other'],
    ['an item of a deleted frame counts as loose', shape('a', 'deleted'), inside, 'f'],
    ['an item of a deleted frame outside is not touched', shape('a', 'deleted'), outside, 'deleted'],
    ['a frame inside never joins', frame('small'), inside, undefined],
  ])('%s', (_, item, rect, frameId) => {
    const board = boardOf([resized, frame('other'), item], rect);
    settleFrame(board, 'f');
    expect(board.children[2].frameId).toBe(frameId);
  });
});

describe('layers', () => {
  it('sends frames to the back and keeps the rest in order', () => {
    const sorted = framesFirst([shape('a'), frame('f'), shape('b'), frame('g')]);
    expect(ids(sorted)).toEqual(['f', 'g', 'a', 'b']);
    expect(framesFirst(sorted)).toBe(sorted);
  });
});

describe('order', () => {
  it.each([
    ['separate orders, with one write', ['a0', 'a1', 'a2'], true],
    ['equal orders', ['a0', 'a0', 'a0'], false],
    ['orders that are not keys', ['', '~', 'é'], false],
    ['a bad digit the package lets through', ['a!', 'a!', 'a"'], false],
  ])('moves a frame to any place among %s', (_, orders, isSound) => {
    const frames = orders.map((order, index) => frame('abc'[index], order));
    for (const id of ['a', 'b', 'c', 'new']) {
      const others = ids(frames).filter((other) => other !== id);
      for (let index = 0; index <= others.length; index++) {
        const board = boardOf(id === 'new' ? [...frames, frame(id)] : frames);
        moveFrame(board, id, index);
        const sorted = sortFrames(board.children);
        expect(sorted[index].id).toBe(id);
        expect(ids(sorted).filter((other) => other !== id)).toEqual(others);
        expect(board.operations.length).toBeLessThanOrEqual(isSound ? 1 : others.length + 1);
      }
    }
  });
});

it.each([
  ['no name', { name: undefined }],
  ['an order that is not text', { order: 3 }],
  ['one corner', { points: [[0, 0]] }],
  ['a corner that is not a number', { points: [[0, 0], [Number.NaN, 1]] }],
])('does not trust a frame with %s', (_, fields) => {
  expect(isFrame({ ...frame('a'), ...fields })).toBe(false);
});
