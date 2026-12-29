'use client';

import { useEffect } from 'react';
import { useUpdateMyPresence } from '@liveblocks/react';
import type { PlaitBoard } from '@plait/core';
import type { LaserPoint } from '../presence';
import { toBoardCursor } from '../remote-cursors';

const SENT_TRAIL_MS = 200;

export function useSharedLaser(board: PlaitBoard | null, isOn: boolean): void {
  const updateMyPresence = useUpdateMyPresence();

  useEffect(() => {
    if (!board || !isOn) return;
    let trail: LaserPoint[] = [];

    const handlePointerMove = ({ clientX, clientY }: PointerEvent) => {
      const { x, y } = toBoardCursor(board, clientX, clientY);
      const now = Date.now();
      trail = [...trail.filter(([, , time]) => now - time < SENT_TRAIL_MS), [x, y, now]];
      updateMyPresence({ laser: trail });
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      updateMyPresence({ laser: null });
    };
  }, [board, isOn, updateMyPresence]);
}
