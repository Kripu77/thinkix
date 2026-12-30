import { useBoardStore } from '@thinkix/storage';
import { STORAGE_KEYS } from '@/shared/constants/storage';

const DAY_MS = 86_400_000;

export async function askToKeepBoards(): Promise<void> {
  const isReturning = useBoardStore.getState().boards.some(({ createdAt }) => Date.now() - createdAt > DAY_MS);
  if (!isReturning) return;
  try {
    if (localStorage.getItem(STORAGE_KEYS.ASKED_TO_KEEP)) return;
    localStorage.setItem(STORAGE_KEYS.ASKED_TO_KEEP, 'true');
    await navigator.storage?.persist?.();
  } catch {
    return;
  }
}
