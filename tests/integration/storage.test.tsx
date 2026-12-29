import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBoard, Transforms, type PlaitBoard, type PlaitElement } from '@plait/core';
import { SyncBusProvider, useSyncBus, type BoardElement } from '@thinkix/collaboration';
import { holdCamera } from '@/features/board/utils/camera';
import { BoardSwitcher, useAutoSave, useBoardStore } from '@/features/storage';
import type { Board } from '@thinkix/storage';

vi.mock('posthog-js', () => ({ default: { capture: vi.fn() } }));

const saveBoard = vi.fn<ReturnType<typeof useBoardStore.getState>['saveBoard']>(async () => true);
const storedBoard = (id: string) => ({ id, name: id }) as Board;
const shape = { id: 'shape', type: 'geometry' } as PlaitElement;

async function draw(canvas: PlaitBoard) {
  Transforms.insertNode(canvas, shape, [0]);
  await Promise.resolve();
}

function mountAutoSave(boardId: string, previousCanvas: PlaitBoard | null = null) {
  useBoardStore.setState({ currentBoard: storedBoard(boardId) });
  const canvas = createBoard([], {});
  const hook = renderHook(({ board }) => useAutoSave({ board }), {
    initialProps: { board: previousCanvas },
  });
  hook.rerender({ board: canvas });
  return { canvas, ...hook };
}

describe('useAutoSave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useBoardStore.setState({ saveBoard });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves changes that did not come from the pointer, once per burst', async () => {
    const { canvas } = mountAutoSave('a');
    await draw(canvas);
    vi.advanceTimersByTime(300);
    await draw(canvas);
    vi.advanceTimersByTime(499);
    expect(saveBoard).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(saveBoard).toHaveBeenCalledOnce();
    expect(saveBoard.mock.calls[0][0]).toMatchObject({ id: 'a', elements: [shape, shape] });
  });

  it('saves only the view when only the view moved, even after an earlier edit', async () => {
    const { canvas } = mountAutoSave('a');
    await draw(canvas);
    vi.runAllTimers();
    saveBoard.mockClear();
    Transforms.setViewport(canvas, { zoom: 2 });
    await Promise.resolve();
    vi.runAllTimers();
    expect(saveBoard).toHaveBeenCalledOnce();
    expect(saveBoard.mock.calls[0][0]).toEqual({ id: 'a', viewport: { zoom: 2 } });
  });

  it('saves a held view in place of the one on screen, and not at all when only that one moves', async () => {
    const { canvas } = mountAutoSave('a');
    const move = async (zoom: number) => {
      Transforms.setViewport(canvas, { zoom });
      await Promise.resolve();
    };
    await move(2);
    holdCamera(canvas);
    await move(9);
    vi.runAllTimers();
    expect(saveBoard).toHaveBeenCalledExactlyOnceWith({ id: 'a', viewport: { origination: [0, 0], zoom: 2 } }, undefined);

    await move(8);
    vi.runAllTimers();
    expect(saveBoard).toHaveBeenCalledOnce();

    await draw(canvas);
    vi.runAllTimers();
    expect(saveBoard.mock.lastCall?.[0]).toMatchObject({ elements: [shape], viewport: { zoom: 2 } });
  });

  it('tries again with the shapes after a save that failed, even if only the view moves', async () => {
    const { canvas } = mountAutoSave('a');
    saveBoard.mockResolvedValueOnce(false);
    await draw(canvas);
    await vi.runAllTimersAsync();
    Transforms.setViewport(canvas, { zoom: 2 });
    await vi.runAllTimersAsync();
    expect(saveBoard.mock.lastCall?.[0]).toMatchObject({ elements: [shape], viewport: { zoom: 2 } });
  });

  it('ignores operations that change nothing, which Plait emits when a board opens', async () => {
    const { canvas } = mountAutoSave('a');
    Transforms.insertNode(canvas, { ...shape, points: [[0, 0]] }, [0]);
    await Promise.resolve();
    vi.runAllTimers();
    saveBoard.mockClear();
    Transforms.setNode(canvas, { type: shape.type }, [0]);
    Transforms.setNode(canvas, { points: [[0, 0]] }, [0]);
    await Promise.resolve();
    vi.runAllTimers();
    expect(saveBoard).not.toHaveBeenCalled();
  });

  it('ignores selection changes', async () => {
    const { canvas } = mountAutoSave('a');
    Transforms.setSelection(canvas, { anchor: [0, 0], focus: [1, 1] });
    await Promise.resolve();
    vi.runAllTimers();
    expect(saveBoard).not.toHaveBeenCalled();
  });

  it('saves a pending change to its own board when switching away', async () => {
    const { canvas, unmount } = mountAutoSave('a');
    await draw(canvas);
    useBoardStore.setState({ currentBoard: storedBoard('b') });
    unmount();
    expect(saveBoard).toHaveBeenCalledOnce();
    expect(saveBoard.mock.calls[0][0]).toMatchObject({ id: 'a', elements: [shape] });
  });

  it('says which room a change was made in, even when it is saved after leaving', async () => {
    const { canvas } = mountAutoSave('a');
    useBoardStore.setState({ openRoom: { roomId: 'room', boardId: 'a', isUnfilled: false } });
    await draw(canvas);
    useBoardStore.setState({ openRoom: null });
    vi.runAllTimers();
    expect(saveBoard).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'a' }), 'room');
  });

  it('never saves the previous canvas into the board that was just opened', async () => {
    useBoardStore.setState({ currentBoard: storedBoard('b') });
    const previousCanvas = createBoard([], {});
    renderHook(() => useAutoSave({ board: previousCanvas }));
    await draw(previousCanvas);
    fireEvent.pointerUp(document.body);
    vi.runAllTimers();
    expect(saveBoard).not.toHaveBeenCalled();
  });

  it.each([
    ['closed', () => window.dispatchEvent(new Event('pagehide'))],
    ['hidden, which on a phone can be the last thing it hears', () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    }],
  ])('saves a pending change when the page is %s', async (_, leave) => {
    const { canvas } = mountAutoSave('a');
    await draw(canvas);
    leave();
    expect(saveBoard).toHaveBeenCalledOnce();
  });
});

describe('useAutoSave in a room', () => {
  const remoteShape: BoardElement = { id: 'remote', type: 'geometry' };

  function mountInRoom(canvas: PlaitBoard) {
    vi.useFakeTimers();
    useBoardStore.setState({ saveBoard, currentBoard: { ...storedBoard('a'), elements: [shape] } });
    const hook = renderHook(
      ({ board }) => {
        useAutoSave({ board });
        return useSyncBus().syncBus;
      },
      { initialProps: { board: null as PlaitBoard | null }, wrapper: SyncBusProvider },
    );
    hook.rerender({ board: canvas });
    return (elements: BoardElement[]) => {
      canvas.children = elements as PlaitElement[];
      hook.result.current.emitRemoteChange(elements);
    };
  }
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves what others changed, without waiting for them to stop', () => {
    const receive = mountInRoom(createBoard([shape], {}));
    receive([shape as unknown as BoardElement, remoteShape]);
    vi.advanceTimersByTime(300);
    receive([remoteShape]);
    vi.advanceTimersByTime(200);
    expect(saveBoard).toHaveBeenCalledOnce();
    expect(saveBoard.mock.calls[0][0]).toMatchObject({ id: 'a', elements: [remoteShape] });
  });

  it('does not save a room that matches what is stored', () => {
    const receive = mountInRoom(createBoard([shape], {}));
    receive([{ ...shape } as unknown as BoardElement]);
    vi.runAllTimers();
    expect(saveBoard).not.toHaveBeenCalled();
  });
});

describe('BoardSwitcher', () => {
  const boards = ['Alpha', 'Beta'].map((name) => ({
    id: name,
    name,
    elementCount: 0,
    createdAt: 0,
    updatedAt: 0,
  }));

  async function openMenu() {
    const handlers = {
      onCreateBoard: vi.fn(),
      onSelectBoard: vi.fn(),
      onDeleteBoard: vi.fn(),
      onRenameBoard: vi.fn(),
    };
    render(<BoardSwitcher boards={boards} currentBoardId="Alpha" {...handlers} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Alpha/ }));
    return { user, ...handlers };
  }

  it('deletes a board only after confirmation', async () => {
    const { user, onDeleteBoard } = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Delete Beta' }));
    expect(onDeleteBoard).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete board' }));
    expect(onDeleteBoard).toHaveBeenCalledExactlyOnceWith('Beta');
  });

  it.each([
    ['commits once on Enter', '{Enter}', [['Beta', 'Alphabet']]],
    ['discards on Escape', '{Escape}', []],
  ])('renaming %s', async (_, key, renames) => {
    const { user, onRenameBoard } = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Rename Beta' }));
    const input = screen.getByRole('textbox', { name: 'Rename Beta' });
    await user.clear(input);
    await user.type(input, `Alphabet${key}`);
    expect(onRenameBoard.mock.calls).toEqual(renames);
  });

  it('shows that the board could not be saved', () => {
    useBoardStore.setState({ saveStatus: 'error' });
    render(
      <BoardSwitcher
        boards={boards}
        currentBoardId="Alpha"
        onCreateBoard={vi.fn()}
        onSelectBoard={vi.fn()}
        onDeleteBoard={vi.fn()}
        onRenameBoard={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Not saved');
  });
});
