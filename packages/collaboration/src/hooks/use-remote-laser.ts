'use client';

import { useOthersListener } from '@liveblocks/react';
import { readPresence, type LaserPoint } from '../presence';

/** Reports the laser of whoever gives `talk`, by its `startedAt`. Null means it is off. */
export function useRemoteLaser(talk: number, onLaser: (trail: LaserPoint[] | null) => void): void {
  useOthersListener((event) => {
    if (event.type !== 'update') return;
    const { presenting, laser } = readPresence(event.user.presence);
    if (presenting?.startedAt === talk) onLaser(laser ?? null);
  });
}
