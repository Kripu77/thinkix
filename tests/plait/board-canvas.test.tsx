import { act, renderHook } from '@testing-library/react';
import { BoardTransforms, Transforms, type PlaitElement, type PlaitPlugin } from '@plait/core';
import { SyncBusProvider, useSyncBus } from '@thinkix/collaboration';
import { TooltipProvider } from '@thinkix/ui';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { BoardCanvas } from '@/features/board/components/BoardCanvas';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';

const NO_PLUGINS: PlaitPlugin[] = [];
const line: PlaitElement = { id: 'a', type: 'scribble', points: [[0, 0], [50, 20], [100, 0]] };

const wrapper = ({ children }: { children: ReactNode }) => (
  <TooltipProvider>
    <BoardProvider>
      <SyncBusProvider>
        <BoardCanvas plugins={NO_PLUGINS} />
        {children}
      </SyncBusProvider>
    </BoardProvider>
  </TooltipProvider>
);

const renderBoard = async () => {
  const { result } = await act(async () =>
    renderHook(() => ({ board: useBoardState().board, syncBus: useSyncBus().syncBus }), { wrapper }),
  );
  return { board: result.current.board!, syncBus: result.current.syncBus };
};

it('sends the board to the room when something is drawn, not when the view moves', async () => {
  const onLocalChange = vi.fn();
  const { board, syncBus } = await renderBoard();
  syncBus.subscribeToLocalChanges(onLocalChange);

  await act(async () => BoardTransforms.updateViewport(board, [40, 40], 2));
  expect(board.viewport.zoom).toBe(2);
  expect(onLocalChange).not.toHaveBeenCalled();

  await act(async () => Transforms.insertNode(board, line, [0]));
  expect(onLocalChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'a' })]);
});

it('keeps a newer board when React renders an older one', async () => {
  const { board } = await renderBoard();

  await act(async () => {
    Transforms.insertNode(board, line, [0]);
    await Promise.resolve();
    board.children = [];
  });
  expect(board.children).toEqual([]);
});
