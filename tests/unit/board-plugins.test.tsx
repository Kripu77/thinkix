import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaitBoard, PlaitElement, Transforms, CoreTransforms, type Point } from '@plait/core';
import { BoardCreationMode, setCreationMode, type PlaitTextBoard } from '@plait/common';
import { ReactEditor } from 'slate-react';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';
import { showFullscreenImage } from '@/features/board/plugins/add-image-interactions';
import { addTextRenderer } from '@/features/board/plugins/add-text-renderer';
import { addPenMode } from '@/features/board/plugins/add-pen-mode';
import { detachMissingShapes } from '@/features/board/utils/bound-arrows';
import { withEraser } from '@/features/board/plugins/with-eraser';
import { withStickyNote } from '@/features/board/plugins/with-sticky-note';
import { withScribbleDraw } from '@/features/board/plugins/scribble/with-scribble-draw';

vi.mock('@plait/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@plait/core')>()),
  toHostPoint: (_board: unknown, x: number, y: number) => [x, y],
  toViewBoxPoint: (_board: unknown, point: Point) => point,
}));
vi.mock('@/features/board/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/board/utils')>()),
  LaserPointer: class {
    init() {}
    destroy() {}
  },
}));
vi.mock('@/features/board/plugins/scribble/scribble-renderer', () => ({
  ScribbleRenderer: class {
    processDrawing() {}
    destroy() {}
  },
}));

const SVG_NS = 'http://www.w3.org/2000/svg';

function createBoard(pointer: string, children: PlaitElement[] = []) {
  const board = {
    children,
    pointer,
    viewport: { zoom: 1 },
    pointerDown: vi.fn(),
    pointerMove: vi.fn(),
    pointerUp: vi.fn(),
    globalPointerUp: vi.fn(),
    touchStart: vi.fn(),
    isHit: () => true,
  } as unknown as PlaitBoard;
  setCreationMode(board, BoardCreationMode.drawing);
  return board;
}

const at = (x: number, y: number) => ({ x, y, pressure: 0.5, tiltX: 0, tiltY: 0 }) as PointerEvent;

describe('arrows whose shape is missing', () => {
  const arrow = (source: string, target: string) =>
    ({ id: 'arrow', type: 'arrow-line', points: [[0, 0], [9, 9]], source: { boundId: source, connection: [1, 0.5], marker: 'none' }, target: { boundId: target, connection: [0, 0.5], marker: 'arrow' } }) as unknown as PlaitElement;
  const shape = (id: string) => ({ id, type: 'geometry', shape: 'rectangle' }) as unknown as PlaitElement;

  it('are detached at the missing end only', () => {
    const intact = [shape('a'), shape('b'), arrow('a', 'b')];
    expect(detachMissingShapes(intact)).toEqual(intact);
    expect(detachMissingShapes([shape('a'), arrow('a', 'gone')])[1]).toMatchObject({
      source: { boundId: 'a' },
      target: { marker: 'arrow' },
    });
    expect(detachMissingShapes([arrow('gone', 'gone')])[0].target).toEqual({ marker: 'arrow' });
  });
});

describe('board plugins', () => {
  let insertNode: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    insertNode = vi.spyOn(Transforms, 'insertNode').mockImplementation(() => {});
    vi.spyOn(PlaitBoard, 'getElementTopHost').mockReturnValue(document.createElementNS(SVG_NS, 'g') as SVGGElement);
    vi.spyOn(PlaitBoard, 'isAlive').mockReturnValue(true);
    vi.spyOn(PlaitBoard, 'getElementHost').mockReturnValue(document.createElementNS(SVG_NS, 'g') as SVGGElement);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('eraser does not fade elements after the stroke has ended', () => {
    const g = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    vi.spyOn(PlaitElement, 'getElementG').mockReturnValue(g);
    vi.spyOn(CoreTransforms, 'removeElements').mockImplementation(() => {});
    const board = createBoard('eraser', []);
    withEraser(board);

    board.pointerDown(at(0, 0));
    board.pointerMove(at(5, 5));
    board.pointerUp(at(5, 5));
    board.children = [{ id: 'a' }] as PlaitElement[];
    vi.runAllTimers();

    expect(g.style.opacity).toBe('');
  });

  it('sticky note creation ends when the pointer is released outside the board', () => {
    const board = createBoard('sticky-note');
    withStickyNote(board);

    board.pointerDown(at(0, 0));
    board.globalPointerUp(at(900, 900));
    board.pointerUp(at(300, 300));

    expect(insertNode).not.toHaveBeenCalled();
  });

  const strokePoints = (call: number) => (insertNode.mock.calls[call][1] as { points: Point[] }).points;
  const drawStroke = (board: PlaitBoard, points: Point[]) => {
    const [first, ...rest] = points;
    board.pointerDown(at(...first));
    for (const point of rest) {
      vi.advanceTimersByTime(40);
      board.pointerMove(at(...point));
    }
  };

  it('a click with the pen inserts nothing', () => {
    const board = createBoard('ink');
    withScribbleDraw(board);

    drawStroke(board, [[10, 10]]);
    board.pointerUp(at(10, 10));

    expect(insertNode).not.toHaveBeenCalled();
  });

  it('a stroke released over a toolbar is kept, once', () => {
    const board = createBoard('ink');
    withScribbleDraw(board);

    drawStroke(board, [[0, 0], [50, 0], [100, 0]]);
    board.globalPointerUp(at(100, 0));
    board.globalPointerUp(at(100, 0));

    expect(insertNode).toHaveBeenCalledTimes(1);
    expect(strokePoints(0)).toHaveLength(3);
  });

  it('closes a stroke that returns to its start, and only that one', () => {
    const board = createBoard('ink');
    withScribbleDraw(board);

    drawStroke(board, [[0, 0], [50, 0], [50, 50], [1, 1]]);
    board.pointerUp(at(1, 1));
    expect(strokePoints(0).at(-1)).toEqual([0, 0]);

    drawStroke(board, [[200, 0], [260, 0]]);
    board.pointerUp(at(260, 0));
    expect(strokePoints(1)).toHaveLength(2);
  });

  it.each([
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
    ['a click on the backdrop', () => (document.body.firstElementChild as HTMLElement).click()],
    ['the close button', () => document.querySelector('button')!.click()],
  ])('fullscreen image closes with %s and stops listening', (_name, close) => {
    showFullscreenImage('data:image/png;base64,x');
    expect(document.querySelector('img')?.src).toBe('data:image/png;base64,x');

    close();
    expect(document.querySelector('img')).toBeNull();

    const removeElement = vi.spyOn(HTMLElement.prototype, 'remove');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(removeElement).not.toHaveBeenCalled();
  });

  describe('text renderer', () => {
    const text = { children: [{ text: 'hi' }] };
    const renderText = (readonly: boolean) => {
      const board = addTextRenderer(createBoard('selection')) as PlaitBoard & PlaitTextBoard;
      const container = document.body.appendChild(document.createElement('div'));
      return board.renderText(container, { board, text, readonly } as never);
    };

    it('can leave edit mode before the editor has mounted', () => {
      const ref = renderText(false);
      expect(() => ref.update({ readonly: true })).not.toThrow();
    });

    it('does not focus an editor that was destroyed meanwhile', async () => {
      const focus = vi.spyOn(ReactEditor, 'focus').mockImplementation(() => {});
      let ref!: ReturnType<typeof renderText>;
      await act(async () => void (ref = renderText(true)));
      await act(async () => ref.update({ readonly: false }));
      ref.destroy();
      await act(async () => void vi.advanceTimersByTime(200));

      expect(focus).not.toHaveBeenCalled();
    });
  });

  it('once a pen is used, touch is ignored but mouse and pen still draw', () => {
    const board = createBoard('ink');
    const { pointerDown } = board;
    const onPenModeChange = vi.fn();
    addPenMode(board, onPenModeChange);

    ['touch', 'pen', 'touch', 'mouse', 'pen'].forEach((pointerType) =>
      board.pointerDown({ pointerType } as PointerEvent)
    );

    const handled = vi.mocked(pointerDown).mock.calls.map(([event]) => event.pointerType);
    expect(handled).toEqual(['touch', 'pen', 'mouse', 'pen']);
    expect(onPenModeChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('switching boards resets the tool and pencil mode to match the new board', () => {
    const { result } = renderHook(useBoardState, { wrapper: BoardProvider });
    act(() => result.current.setBoard(createBoard('selection')));
    act(() => result.current.setActiveTool('eraser'));
    act(() => result.current.setPencilMode(true));
    expect(result.current.state).toMatchObject({ activeTool: 'eraser', isPencilMode: true });

    act(() => result.current.setBoard(createBoard('selection')));

    expect(result.current.state).toMatchObject({ activeTool: 'select', isPencilMode: false });
  });
});
