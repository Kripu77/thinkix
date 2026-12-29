import type { RectangleClient } from '@plait/core';
import { create } from 'zustand';
import { mix, mixRects } from '@/features/board/utils/camera';

interface SurroundStore {
  hole: RectangleClient | null;
  opacity: number;
}

export const useSurroundStore = create<SurroundStore>(() => ({ hole: null, opacity: 0 }));

export function surroundOnTheWay(hole: RectangleClient | null): (progress: number) => void {
  const from = useSurroundStore.getState();
  const target = hole ?? from.hole;
  if (!target) return () => {};

  return (progress) => {
    const cover = 1 - Math.sin(Math.PI * progress) ** 0.6;
    useSurroundStore.setState({
      hole: progress === 1 ? hole : mixRects(from.hole ?? target, target, progress),
      opacity: mix(from.opacity, hole ? 1 : 0, progress) * cover,
    });
  };
}
