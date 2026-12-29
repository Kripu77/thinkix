'use client';

import { useOthersListener } from '@liveblocks/react';
import { readPresence, type LaserPoint } from '../presence';

export function useRemoteLaser(talk: number, onLaser: (trail: LaserPoint[] | null) => void): void {
  useOthersListener((event) => {
    if (event.type !== 'update') return;
    const { presenting, laser } = readPresence(event.user.presence);
    if (presenting?.startedAt === talk) onLaser(laser ?? null);
  });
}
