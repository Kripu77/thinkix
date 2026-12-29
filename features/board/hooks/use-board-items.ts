import { useEffect, useReducer } from 'react';
import { useBoard } from '@plait-board/react-board';
import type { PlaitElement } from '@plait/core';
import { useOptionalSyncBus } from '@thinkix/collaboration';

/** What is on the board now. `useBoard` alone misses changes from other people. */
export function useBoardItems(): PlaitElement[] {
  const board = useBoard();
  const syncBus = useOptionalSyncBus()?.syncBus;
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  useEffect(() => syncBus?.subscribeToRemoteChanges(() => refresh()), [syncBus]);
  return board.children;
}
