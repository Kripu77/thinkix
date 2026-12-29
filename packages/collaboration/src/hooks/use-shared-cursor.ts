'use client';

import { useEffect } from 'react';
import { useUpdateMyPresence } from '@liveblocks/react';
import { PlaitBoard } from '@plait/core';
import { toBoardPoint } from '@thinkix/plait-utils';
import { observeBoardGeometry } from '../remote-cursors';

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
        if (!pointer) return;
        const [x, y] = toBoardPoint(board, pointer.clientX, pointer.clientY);
        updateMyPresence({ cursor: { x, y } });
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
