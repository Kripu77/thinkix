'use client';

import { useEffect } from 'react';
import { useUpdateMyPresence } from '@liveblocks/react';
import type { PlaitBoard } from '@plait/core';
import { toBoardPoint } from '@thinkix/plait-utils';
import type { LaserPoint } from '../presence';

const SENT_TRAIL_MS = 200;

export function useSharedLaser(board: PlaitBoard | null, isOn: boolean): void {
  const updateMyPresence = useUpdateMyPresence();

  useEffect(() => {
    if (!board || !isOn) return;
    let trail: LaserPoint[] = [];

    const handlePointerMove = ({ clientX, clientY }: PointerEvent) => {
      const point = toBoardPoint(board, clientX, clientY);
      const now = Date.now();
      trail = [...trail.filter(([, , time]) => now - time < SENT_TRAIL_MS), [...point, now]];
      updateMyPresence({ laser: trail });
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      updateMyPresence({ laser: null });
    };
  }, [board, isOn, updateMyPresence]);
}
