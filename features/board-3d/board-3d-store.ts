import type { ComponentType } from 'react';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { useIsInTalk } from '@/features/present/present-store';
import type { Angle } from './views';

interface Board3DStore {
  Stage: ComponentType | null;
  isWanted: boolean;
  isOpen: boolean;
  angle: Angle;
}

export const useBoard3DStore = create<Board3DStore>(() => ({
  Stage: null,
  isWanted: false,
  isOpen: false,
  angle: { polar: 0.9, azimuth: -0.5 },
}));

export function useIsBoardAway(): boolean {
  const isInTalk = useIsInTalk();
  const isOpen = useBoard3DStore((store) => store.isOpen);
  return isInTalk || isOpen;
}

const loadStage = () => import('./Stage').then((module) => module.Stage);

function preloadStage(): void {
  loadStage().catch(() => {});
}

export const BOARD_3D_PRELOAD = { onPointerEnter: preloadStage, onFocus: preloadStage };

const hasWebGL = () => document.createElement('canvas').getContext('webgl2') !== null;

export function closeBoard3D(): void {
  useBoard3DStore.setState({ isWanted: false, isOpen: false });
}

export function failBoard3D(title: string, description: string): void {
  closeBoard3D();
  toast.error(title, { description });
}

export async function openBoard3D(): Promise<void> {
  const { isWanted } = useBoard3DStore.getState();
  if (isWanted) {
    closeBoard3D();
    return;
  }
  if (!hasWebGL()) {
    failBoard3D('3D view needs WebGL', 'Turn on hardware acceleration in your browser, then try again.');
    return;
  }
  useBoard3DStore.setState({ isWanted: true });
  try {
    useBoard3DStore.setState({ Stage: await loadStage() });
  } catch {
    failBoard3D('3D view did not load', 'Check your connection, then reload the page.');
  }
}
