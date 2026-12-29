import { act, render } from '@testing-library/react';
import { BoardTransforms, Transforms, type PlaitBoard, type PlaitElement } from '@plait/core';
import { SyncBusProvider, useSyncBus } from '@thinkix/collaboration';
import { TooltipProvider } from '@thinkix/ui';
import { useEffect } from 'react';
import { expect, it, vi } from 'vitest';
import { BoardCanvas } from '@/features/board/components/BoardCanvas';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';

const line: PlaitElement = { id: 'a', type: 'scribble', points: [[0, 0], [50, 20], [100, 0]] };

it('sends the board to the room when something is drawn, not when the view moves', async () => {
  const onLocalChange = vi.fn();
  let board: PlaitBoard | null = null;
  function Probe() {
    board = useBoardState().board;
    const { syncBus } = useSyncBus();
    useEffect(() => syncBus.subscribeToLocalChanges(onLocalChange), [syncBus]);
    return null;
  }
  await act(async () => {
    render(
      <TooltipProvider>
        <BoardProvider>
          <SyncBusProvider>
            <BoardCanvas />
            <Probe />
          </SyncBusProvider>
        </BoardProvider>
      </TooltipProvider>,
    );
  });

  await act(async () => BoardTransforms.updateViewport(board!, [40, 40], 2));
  expect(board!.viewport.zoom).toBe(2);
  expect(onLocalChange).not.toHaveBeenCalled();

  await act(async () => Transforms.insertNode(board!, line, [0]));
  expect(onLocalChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'a' })]);
});
