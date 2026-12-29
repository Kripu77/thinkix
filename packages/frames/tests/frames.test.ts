import { describe, expect, it } from 'vitest';
import {
  findFrameFor,
  fitCamera,
  framesFirst,
  getMembers,
  isFrame,
  placeFrame,
  settleMembers,
  sortFrames,
  type Frame,
  type Point,
} from '../src';

const frame = (id: string, order = 'a0', points: [Point, Point] = [[0, 0], [100, 100]]): Frame => ({
  id,
  type: 'frame',
  name: id,
  order,
  points,
});
const shape = (id: string, frameId?: string) => ({ id, type: 'geometry', frameId });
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
    expect(getMembers([{ ...small, frameId: 'large' }, shape('a', 'large')], new Set(['large']))).toHaveLength(1);
  });
});

describe('settling members after a frame is drawn or resized', () => {
  const resized = frame('f', 'a0', [[0, 0], [100, 100]]);
  const inside = { x: 90, y: 40, width: 16, height: 20 };
  const outside = { x: 95, y: 40, width: 16, height: 20 };

  it.each([
    ['a loose item inside joins', shape('a'), inside, [['a', 'f']]],
    ['a loose item outside stays loose', shape('a'), outside, []],
    ['a member inside stays', shape('a', 'f'), inside, []],
    ['a member outside is freed', shape('a', 'f'), outside, [['a', undefined]]],
    ['a member of another frame stays there', shape('a', 'other'), inside, []],
    ['an item of a deleted frame counts as loose', shape('a', 'deleted'), inside, [['a', 'f']]],
    ['an item of a deleted frame outside is not touched', shape('a', 'deleted'), outside, []],
    ['a frame inside never joins', frame('small'), inside, []],
  ])('%s', (_, item, rect, changes) => {
    expect([...settleMembers(resized, [resized, frame('other'), item], () => rect)]).toEqual(changes);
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
  const place = (frames: Frame[], id: string, index: number) => {
    const orders = placeFrame(frames, id, index);
    const known = frames.some((item) => item.id === id) ? frames : [...frames, frame(id)];
    return { orders, sorted: sortFrames(known.map((item) => ({ ...item, order: orders.get(item.id) ?? item.order }))) };
  };

  it.each([
    ['separate orders', ['a0', 'a1', 'a2'], 1],
    ['equal orders', ['a0', 'a0', 'a0'], 3],
    ['orders that are not keys', ['', '~', 'é'], 3],
    ['a bad digit the package lets through', ['a!', 'a!', 'a"'], 3],
  ])('moves a frame to any place among %s', (_, orders, mostWrites) => {
    const frames = orders.map((order, index) => frame('abc'[index], order));
    for (const id of ['a', 'b', 'c', 'new']) {
      for (let index = 0; index < 3; index++) {
        const placed = place(frames, id, index);
        expect(placed.sorted[index].id).toBe(id);
        expect(ids(placed.sorted).filter((other) => other !== id)).toEqual(ids(frames).filter((other) => other !== id));
        expect(placed.orders.size).toBeLessThanOrEqual(id === 'new' ? mostWrites + 1 : mostWrites);
      }
    }
  });

  it('writes one frame when the orders around it are sound', () => {
    const frames = [frame('a', 'a0'), frame('b', 'a1'), frame('c', 'a2')];
    expect([...placeFrame(frames, 'c', 0).keys()]).toEqual(['c']);
    expect([...placeFrame(frames, 'new', 3).keys()]).toEqual(['new']);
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

describe('fitCamera', () => {
  it.each([
    ['landscape', { width: 1000, height: 500 }, 2.3],
    ['portrait', { width: 400, height: 1000 }, 1.8],
  ])('fills a %s view and centres the frame', (_, container, expectedZoom) => {
    const { zoom, origination } = fitCamera({ x: 100, y: 50, width: 200, height: 200 }, container, 20);
    expect(zoom).toBeCloseTo(expectedZoom);
    expect(origination[0] + container.width / zoom / 2).toBeCloseTo(200);
    expect(origination[1] + container.height / zoom / 2).toBeCloseTo(150);
  });

  it('stays within the zoom that Plait allows', () => {
    const view = { width: 800, height: 600 };
    expect(fitCamera({ x: 0, y: 0, width: 0, height: 0 }, view, 20).zoom).toBe(4);
    expect(fitCamera({ x: 0, y: 0, width: 1e6, height: 1 }, view, 20).zoom).toBe(0.1);
    expect(fitCamera({ x: 0, y: 0, width: 100, height: 100 }, { width: 30, height: 30 }, 20).zoom).toBe(0.1);
  });
});
