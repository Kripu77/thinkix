import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import {
  calculateFocusedViewport,
  insertElementDirect,
  insertElementsSafely,
} from '@/features/board/utils/insertion';
import { fitCamera } from '@/features/board/utils/camera';

const bounds = vi.hoisted(() => vi.fn());
vi.mock('@plait/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@plait/core')>()),
  getBoundingRectangleByElements: bounds,
}));

const element = { id: 'new', type: 'mindmap' } as PlaitElement;

function createBoard(children: PlaitElement[] = []) {
  return { children, insertFragment: vi.fn(), apply: vi.fn() } as unknown as PlaitBoard;
}

describe('inserting elements', () => {
  beforeEach(() => {
    bounds.mockReset().mockReturnValue({ x: -100, y: -50, width: 200, height: 100 });
  });

  it.each([
    ['at the origin of an empty board', [], [0, 0]],
    ['to the right of existing content', [{ id: 'old' }], [200, -50]],
  ])('places them %s', (_, children, position) => {
    const board = createBoard(children);
    insertElementsSafely(board, [element]);
    insertElementDirect(board, element);

    expect(vi.mocked(board.insertFragment).mock.calls[0][1]).toEqual(position);
    expect(board.apply).toHaveBeenCalledWith({
      type: 'insert_node',
      node: { ...element, points: [position] },
      path: [children.length],
    });
  });

  it('falls back to the origin when the content cannot be measured', () => {
    bounds.mockImplementation(() => {
      throw new Error('not mounted');
    });
    const board = createBoard([{ id: 'old' }]);
    insertElementsSafely(board, [element]);
    expect(vi.mocked(board.insertFragment).mock.calls[0][1]).toEqual([0, 0]);
  });

  it('inserts a copy, so the source stays untouched', () => {
    const board = createBoard();
    insertElementsSafely(board, [element]);
    const [inserted] = vi.mocked(board.insertFragment).mock.calls[0][0]!.elements!;
    expect(inserted).toEqual(element);
    expect(inserted).not.toBe(element);
  });
});

describe('calculateFocusedViewport', () => {
  it('zooms out just enough to fit and centres the content', () => {
    const { zoom, origination } = calculateFocusedViewport(
      { x: 100, y: 200, width: 1200, height: 800 },
      { width: 800, height: 600 },
      1,
    )!;
    expect(zoom).toBeCloseTo(800 / 1392);
    expect(origination[0] + 400 / zoom).toBeCloseTo(700);
    expect(origination[1] + 300 / zoom).toBeCloseTo(600);
  });

  it('keeps the current zoom when the content already fits', () => {
    const viewport = calculateFocusedViewport(
      { x: 40, y: 60, width: 240, height: 180 },
      { width: 1200, height: 800 },
      0.8,
    );
    expect(viewport?.zoom).toBe(0.8);
  });

  it('ignores content without a size', () => {
    const size = { width: 1200, height: 800 };
    expect(calculateFocusedViewport({ x: 0, y: 0, width: 0, height: 180 }, size, 1)).toBeNull();
  });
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
