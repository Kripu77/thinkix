import type { PlaitBoard } from '@plait/core';
import { CUSTOM_EVENTS, STORAGE_KEYS } from '@/shared/constants';
import { HANDDRAWN_FONT } from '@thinkix/shared';

const HANDDRAWN_BOARDS = new WeakSet<PlaitBoard>();

export function isHanddrawn(board: PlaitBoard): boolean {
  return HANDDRAWN_BOARDS.has(board);
}

export function markHanddrawn(board: PlaitBoard, enabled: boolean): void {
  if (enabled) HANDDRAWN_BOARDS.add(board);
  else HANDDRAWN_BOARDS.delete(board);
  // Read by patches/@plait%2Fcommon when it measures text.
  (board as PlaitBoard & { fontFamily?: string }).fontFamily = enabled ? HANDDRAWN_FONT : undefined;
}

export function getStoredHanddrawn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEYS.HANDDRAWN) === 'true';
  } catch {
    return false;
  }
}

export function storeHanddrawn(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.HANDDRAWN, String(enabled));
  } catch {
    return;
  }
}

export function turnOnHanddrawn(): void {
  storeHanddrawn(true);
  window.dispatchEvent(new Event(CUSTOM_EVENTS.HANDDRAWN_ON));
}
