import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardTransforms, PlaitBoard, Transforms, type PlaitElement } from '@plait/core';
import { STICKY_NOTE_POINTER } from '@/shared/constants';
import { withStickyNote } from '@/features/board/plugins/with-sticky-note';
import { estimateStickySize, isStickyColorName } from '@thinkix/board-tools/elements/sticky-note';

vi.mock('@plait/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@plait/core')>()),
  toHostPoint: (_: unknown, x: number, y: number) => [x, y],
  toViewBoxPoint: (_: unknown, point: unknown) => point,
}));

describe('estimateStickySize', () => {
  it('is square when empty', () => {
    const { width, height } = estimateStickySize('');
    expect(width).toBe(height);
  });

  it('widens up to a limit, then wraps into more height', () => {
    const short = estimateStickySize('Short');
    const long = estimateStickySize('a'.repeat(500));
    expect(long.width).toBeGreaterThan(short.width);
    expect(long.width).toBeLessThanOrEqual(320);
    expect(long.height).toBeGreaterThan(short.height);
  });

  it('leaves room for every line', () => {
    expect(estimateStickySize('x\n'.repeat(29) + 'x').height).toBeGreaterThanOrEqual(30 * 18);
  });
});

it.each([
  ['yellow', true],
  ['toString', false],
  ['constructor', false],
])('isStickyColorName(%s) is %s', (name, expected) => {
  expect(isStickyColorName(name)).toBe(expected);
});

describe('withStickyNote', () => {
  const pointerEvent = (x: number, y: number) => ({ x, y }) as PointerEvent;
  const handlers = { pointerDown: vi.fn(), pointerMove: vi.fn(), pointerUp: vi.fn() };
  let board: PlaitBoard;

  beforeEach(() => {
    vi.spyOn(Transforms, 'insertNode').mockImplementation(() => {});
    vi.spyOn(BoardTransforms, 'updatePointerType').mockImplementation(() => {});
    board = { children: [], pointer: STICKY_NOTE_POINTER, viewport: { zoom: 1 }, ...handlers } as unknown as PlaitBoard;
    withStickyNote(board);
  });

  it('adds a tagged note and returns to the selection tool', () => {
    board.pointerDown(pointerEvent(100, 100));
    board.pointerUp(pointerEvent(200, 200));
    expect(Transforms.insertNode).toHaveBeenCalledWith(
      board,
      expect.objectContaining({ subtype: 'stickyNote' }),
      [0],
    );
    expect(BoardTransforms.updatePointerType).toHaveBeenCalledWith(board, 'selection');
  });

  it('centres a full-size note on a click, and draws one from where a drag starts', () => {
    board.pointerDown(pointerEvent(300, 300));
    board.pointerUp(pointerEvent(301, 300));
    board.pointerDown(pointerEvent(300, 300));
    board.pointerUp(pointerEvent(150, 220));
    const placed = vi.mocked(Transforms.insertNode).mock.calls.map(([, note]) => (note as PlaitElement).points);
    expect(placed).toEqual([[[200, 200], [400, 400]], [[150, 150], [300, 300]]]);
  });

  it('ignores a release that did not start on the board', () => {
    board.pointerUp(pointerEvent(200, 200));
    expect(Transforms.insertNode).not.toHaveBeenCalled();
  });

  it('leaves other tools alone', () => {
    board.pointer = 'selection';
    const event = pointerEvent(100, 100);
    board.pointerDown(event);
    board.pointerMove(event);
    board.pointerUp(event);
    Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalledWith(event));
    expect(Transforms.insertNode).not.toHaveBeenCalled();
  });
});
