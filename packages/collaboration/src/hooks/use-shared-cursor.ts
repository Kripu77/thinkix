'use client';

import { useEffect } from 'react';
import { useUpdateMyPresence } from '@liveblocks/react';
import { PlaitBoard } from '@plait/core';
import { observeBoardGeometry, toBoardCursor } from '../remote-cursors';

/** Shows the others where this tab's pointer is on the board. */
export function useSharedCursor(board: PlaitBoard | null): void {
  const updateMyPresence = useUpdateMyPresence();

  useEffect(() => {
    if (!board) return;
    const container = PlaitBoard.getBoardContainer(board);
    let frame = 0;
    let pointer: { clientX: number; clientY: number } | null = null;

    const publish = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (pointer) updateMyPresence({ cursor: toBoardCursor(board, pointer.clientX, pointer.clientY) });
      });
    };
    const handlePointerMove = ({ target, clientX, clientY }: PointerEvent) => {
      if (!(target instanceof Node) || !container.contains(target)) return;
      pointer = { clientX, clientY };
      publish();
    };
    const hideCursor = () => {
      cancelAnimationFrame(frame);
      pointer = null;
      updateMyPresence({ cursor: null });
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', hideCursor);
    const stopObserving = observeBoardGeometry(board, publish);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', hideCursor);
      stopObserving();
      hideCursor();
    };
  }, [board, updateMyPresence]);
}
