export const canSync = () => navigator.locks !== undefined;

const RELEASE_MS = 1_000;
const lockName = (boardId: string) => `thinkix-open-${boardId}`;

export function holdOpen(boardId: string): () => void {
  const closing = new AbortController();
  const isReleased = new Promise((resolve) => closing.signal.addEventListener('abort', resolve));
  void navigator.locks?.request(lockName(boardId), { mode: 'shared' }, () => isReleased);
  return () => closing.abort();
}

export async function whileClosed(boardId: string, run: () => Promise<boolean>): Promise<boolean> {
  try {
    return await navigator.locks.request(lockName(boardId), { signal: AbortSignal.timeout(RELEASE_MS) }, run);
  } catch {
    return false;
  }
}
