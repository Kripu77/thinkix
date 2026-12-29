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

it('sends the board to the room when something is drawn, not when the view moves', async () => {
  const onLocalChange = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TooltipProvider>
      <BoardProvider>
        <SyncBusProvider>
          <BoardCanvas isInTalk={false} plugins={NO_PLUGINS} />
          {children}
        </SyncBusProvider>
      </BoardProvider>
    </TooltipProvider>
  );
  const { result } = await act(async () =>
    renderHook(() => ({ board: useBoardState().board, syncBus: useSyncBus().syncBus }), { wrapper }),
  );
  const board = result.current.board!;
  result.current.syncBus.subscribeToLocalChanges(onLocalChange);

  await act(async () => BoardTransforms.updateViewport(board, [40, 40], 2));
  expect(board.viewport.zoom).toBe(2);
  expect(onLocalChange).not.toHaveBeenCalled();

  await act(async () => Transforms.insertNode(board, line, [0]));
  expect(onLocalChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'a' })]);
});
