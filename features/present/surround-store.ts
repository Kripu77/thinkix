import type { Rect } from '@thinkix/frames';
import { create } from 'zustand';

interface SurroundStore {
  /** The part of the board that stays in view. Null while nothing is covered. */
  hole: Rect | null;
  opacity: number;
}

export const useSurroundStore = create<SurroundStore>(() => ({ hole: null, opacity: 0 }));

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

function mixRects(from: Rect, to: Rect, progress: number): Rect {
  return {
    x: mix(from.x, to.x, progress),
    y: mix(from.y, to.y, progress),
    width: mix(from.width, to.width, progress),
    height: mix(from.height, to.height, progress),
  };
}

/** Moves the cover to a new hole with the camera, or away for null. It clears halfway, so people see where they go. */
export function surroundOnTheWay(hole: Rect | null): (progress: number) => void {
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
