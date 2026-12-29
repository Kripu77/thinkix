import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BoardTransforms,
  PlaitBoard,
  createBoard,
  deleteFragment,
  duplicateElements,
  getSelectedElements,
  isDragging,
  type PlaitElement,
} from '@plait/core';
import { TooltipProvider } from '@thinkix/ui';
import { useBoard } from '@plait-board/react-board';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CanvasModePanel } from '@/features/board/grid/components/CanvasModePanel';
import { BoardToolbar } from '@/features/toolbar/components/BoardToolbar';
import { UndoRedoButtons } from '@/features/toolbar/components/UndoRedoButtons';
import { ZoomToolbar } from '@/features/toolbar/components/ZoomToolbar';
import { SelectionToolbar } from '@/features/toolbar/components/inline';

vi.mock('@/features/board/hooks/use-board-state', () => ({ useBoardState: vi.fn() }));
vi.mock('@plait/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@plait/core')>()),
  getSelectedElements: vi.fn(() => []),
  getRectangleByElements: () => ({ x: 0, y: 0, width: 10, height: 10 }),
  toHostPointFromViewBoxPoint: (_: unknown, point: unknown) => point,
  toScreenPointFromHostPoint: (_: unknown, point: unknown) => point,
  deleteFragment: vi.fn(),
  duplicateElements: vi.fn(),
  isDragging: vi.fn(() => false),
}));

const rectangle = (fields = {}) =>
  ({
    id: 'a',
    type: 'geometry',
    shape: 'rectangle',
    points: [[0, 0], [10, 10]],
    text: { children: [{ text: 'Hi', 'font-size': '24' }] },
    ...fields,
  }) as PlaitElement;

const setActiveTool = vi.fn();
const toggleHanddrawn = vi.fn();
let board: PlaitBoard;

function select(...elements: PlaitElement[]) {
  vi.mocked(getSelectedElements).mockReturnValue(elements);
}

beforeEach(() => {
  board = createBoard([]);
  board.undo = vi.fn();
  board.redo = vi.fn();
  select();
  vi.spyOn(PlaitBoard, 'hasBeenTextEditing').mockReturnValue(false);
  vi.mocked(useBoard).mockReturnValue(board);
  vi.mocked(useBoardState).mockReturnValue({
    board,
    state: { isMobile: false, activeTool: 'select', handdrawn: false },
    setActiveTool,
    toggleHanddrawn,
  } as never);
});

describe('buttons work from the keyboard and only on a primary click', () => {
  it.each([
    ['Undo', () => board.undo],
    ['Redo', () => board.redo],
    ['Hand-drawn style', () => toggleHanddrawn],
    ['Duplicate', () => duplicateElements],
    ['Delete', () => deleteFragment],
  ])('%s', async (name, getAction) => {
    board.history = { undos: [[]], redos: [[]] };
    select(rectangle());
    render(<><UndoRedoButtons /><BoardToolbar /></>, { wrapper: TooltipProvider });
    const button = screen.getByRole('button', { name });

    fireEvent.pointerDown(button, { button: 2 });
    expect(getAction()).not.toHaveBeenCalled();
    act(() => button.focus());
    await userEvent.keyboard('{Enter}');
    expect(getAction()).toHaveBeenCalledTimes(1);
  });
});

describe('BoardToolbar', () => {
  it('switches tools and marks the active one', async () => {
    render(<BoardToolbar />, { wrapper: TooltipProvider });
    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Arrow' }));
    expect(setActiveTool).toHaveBeenCalledWith('arrow');
  });

  it('picks a tool by its letter, with Caps Lock on but not with Shift', () => {
    render(<BoardToolbar />, { wrapper: TooltipProvider });
    fireEvent.keyDown(window, { key: 'R', shiftKey: true });
    expect(setActiveTool).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'R' });
    expect(setActiveTool).toHaveBeenCalledWith('rectangle');
  });
});

describe('UndoRedoButtons', () => {
  it.each([
    [{ key: 'z', metaKey: true }, 'undo'],
    [{ key: 'z', ctrlKey: true, shiftKey: true }, 'redo'],
    [{ key: 'y', ctrlKey: true }, 'redo'],
  ] as const)('handles %j', (init, action) => {
    board.history = { undos: [[]], redos: [[]] };
    render(<><UndoRedoButtons /><input /></>, { wrapper: TooltipProvider });
    fireEvent.keyDown(screen.getByRole('textbox'), init);
    expect(board[action]).not.toHaveBeenCalled();
    fireEvent.keyDown(window, init);
    expect(board[action]).toHaveBeenCalledTimes(1);
  });
});

describe('ZoomToolbar', () => {
  it.each([
    ['Zoom in', 4],
    ['Zoom out', 0.1],
  ])('disables %s at the limit Plait enforces', (name, zoom) => {
    board.viewport = { zoom };
    render(<ZoomToolbar />, { wrapper: TooltipProvider });
    expect(screen.getByRole('button', { name })).toBeDisabled();
  });

  it('steps the zoom', async () => {
    const updateZoom = vi.spyOn(BoardTransforms, 'updateZoom').mockImplementation(() => {});
    render(<ZoomToolbar />, { wrapper: TooltipProvider });
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(updateZoom).toHaveBeenCalledWith(board, 1.1);
  });
});

describe('SelectionToolbar', () => {
  it('shows the new values when the selection or the element changes', () => {
    select(rectangle());
    const { rerender } = render(<SelectionToolbar />, { wrapper: TooltipProvider });
    expect(screen.getByText('24')).toBeInTheDocument();
    select(rectangle({ text: { children: [{ text: 'Hi', 'font-size': '48' }] } }));
    rerender(<SelectionToolbar />);
    expect(screen.getByText('48')).toBeInTheDocument();
  });

  it('comes back after a drag that ends outside the board', () => {
    select(rectangle());
    render(<SelectionToolbar />, { wrapper: TooltipProvider });
    vi.mocked(isDragging).mockReturnValueOnce(true);
    act(() => board.pointerMove({} as PointerEvent));
    expect(screen.queryByTestId('selection-toolbar')).toBeNull();
    act(() => board.globalPointerUp({} as PointerEvent));
    expect(screen.getByTestId('selection-toolbar')).toBeInTheDocument();
  });
});

describe('CanvasModePanel', () => {
  const handlers = { onTypeChange: vi.fn(), onDensityChange: vi.fn(), onShowMajorChange: vi.fn() };

  it('reports each choice', async () => {
    render(<CanvasModePanel config={{ type: 'square', density: 24, showMajor: false }} {...handlers} />);
    expect(screen.getByRole('radio', { name: 'Lines' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Dots' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Major lines' }));
    expect(handlers.onTypeChange).toHaveBeenCalledWith('dot');
    expect(handlers.onShowMajorChange).toHaveBeenCalledWith(true);
  });

  it.each([
    ['blank', 'grid-settings-container'],
    ['dot', 'major-grid-container'],
  ] as const)('takes the unused settings of %s out of the tab order', (type, testId) => {
    render(<CanvasModePanel config={{ type, density: 24, showMajor: false }} {...handlers} />);
    expect(screen.getByTestId(testId)).toHaveAttribute('inert');
  });
});
