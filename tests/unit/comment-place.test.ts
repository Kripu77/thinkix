import { describe, expect, it } from 'vitest';
import { KEY_TO_ELEMENT_MAP, createBoard, type PlaitElement, type Point } from '@plait/core';
import { groupByDistance, toPoint, toSelectionPlace } from '@/features/comments/place';

const pins = (...points: Point[]) => points.map((point) => ({ point }));

describe('groupByDistance', () => {
  it('puts a pin in one group only, and starts a new one at the edge of its reach', () => {
    const [first, near, edge, nearBoth] = pins([0, 0], [20, 0], [34, 0], [30, 0]);
    expect(groupByDistance([first, near, edge, nearBoth], 34)).toEqual([[first, near, nearBoth], [edge]]);
  });

  it('does not chain a row of pins into one group', () => {
    const row = pins([0, 0], [30, 0], [60, 0], [90, 0]);
    expect(groupByDistance(row, 34).map((group) => group.length)).toEqual([2, 2]);
  });
});

describe('a comment on an element', () => {
  it('starts at the corner of a rotated element, and turns when it is turned', () => {
    const box = { x: 100, y: 100, width: 200, height: 100 };
    const shape: PlaitElement = { id: 'shape', type: 'geometry', angle: Math.PI / 2, points: [[100, 100], [300, 200]] };
    const board = createBoard([shape], {});
    board.getRectangle = () => box;
    KEY_TO_ELEMENT_MAP.set(board, new Map([[shape.id, shape]]));

    const place = toSelectionPlace(board, [shape]);
    const [x, y] = toPoint(board, place);
    expect([x, y]).toEqual([expect.closeTo(place.x), expect.closeTo(place.y)]);

    shape.angle = 0;
    const [turnedX, turnedY] = toPoint(board, place);
    expect(Math.hypot(turnedX - 200, turnedY - 150)).toBeCloseTo(Math.hypot(x - 200, y - 150));
    expect(Math.hypot(turnedX - x, turnedY - y)).toBeGreaterThan(50);
  });
});
