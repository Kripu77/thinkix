'use client';

import { useEffect, useState } from 'react';
import { useOthers, useUpdateMyPresence } from '@liveblocks/react';
import { PlaitBoard } from '@plait/core';
import { observeBoardGeometry, toBoardCursor, trackRemoteCursors, type RemoteCursors } from '../remote-cursors';

const NO_CURSORS: RemoteCursors = new Map();

export function useCursorTracking(board: PlaitBoard | null): RemoteCursors {
  const updateMyPresence = useUpdateMyPresence();
  const others = useOthers();
  const [tracked, setTracked] = useState({ others, cursors: NO_CURSORS });

  if (tracked.others !== others) {
    // eslint-disable-next-line react-hooks/purity -- the arrival time is what makes a cursor idle later
    setTracked({ others, cursors: trackRemoteCursors(tracked.cursors, others, Date.now()) });
  }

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
    // Liveblocks never sends undefined, so only null clears the cursor for others.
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

  return tracked.cursors;
}
