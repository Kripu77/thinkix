import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import {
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
  afterEach(() => vi.unstubAllGlobals());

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

  it('shows only the new shapes when a new frame goes in ahead of the old ones', () => {
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
    const [oldFrame, oldShape, newFrame] = ['old-frame', 'old-shape', 'new-frame'].map((id) => ({ id }) as PlaitElement);
    const board = createBoard([oldFrame, oldShape]);
    Object.assign(board, { isRecursion: () => false });
    vi.mocked(board.insertFragment).mockImplementation(() => {
      board.children = [oldFrame, newFrame, oldShape, element];
      bounds.mockReturnValue(null);
    });
    insertElementsSafely(board, [newFrame, element]);
    expect(bounds).toHaveBeenLastCalledWith(board, [newFrame, element], true);
  });
});

describe('fitCamera', () => {
  const wide = { width: 1000, height: 500 };

  it.each([
    ['fills a wide view', wide, { padding: 20 }, 2.3],
    ['fills a tall view', { width: 400, height: 1000 }, { padding: 20 }, 1.8],
    ['does not zoom in past a limit', wide, { maxZoom: 0.8 }, 0.8],
    ['does not zoom out past a limit', wide, { minZoom: 3 }, 3],
    ['keeps to what Plait allows when there is no room', { width: 30, height: 30 }, { padding: 20 }, 0.1],
  ])('%s, with the content in the middle', (_, container, options, expectedZoom) => {
    const { zoom, origination } = fitCamera({ x: 100, y: 50, width: 200, height: 200 }, container, options);
    expect(zoom).toBeCloseTo(expectedZoom);
    expect(origination[0] + container.width / zoom / 2).toBeCloseTo(200);
    expect(origination[1] + container.height / zoom / 2).toBeCloseTo(150);
  });
});
