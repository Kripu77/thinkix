import type { PlaitBoard } from '@plait/core';
import type { Presenting } from '@thinkix/collaboration';
import { create } from 'zustand';

interface PresentStore {
  /** What this tab presents, or null. */
  presenting: Presenting | null;
}

export const usePresentStore = create<PresentStore>(() => ({ presenting: null }));

export const useIsPresenting = () => usePresentStore(({ presenting }) => presenting !== null);

/** Starts at `frameId`, or at the first frame. */
export const startPresenting: (board: PlaitBoard, frameId?: string) => void = () => {};
