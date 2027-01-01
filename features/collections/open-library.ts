import type { ComponentType } from 'react';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { openPanel, setLibrary, useLibrary } from './store';

export const useLibraryParts = create<{ Library?: ComponentType }>(() => ({}));

const loadParts = () => Promise.all([import('./components/Library'), import('./flight')]);

const preload = () => void loadParts().catch(() => {});
export const LIBRARY_PRELOAD = { onPointerEnter: preload, onFocus: preload };

async function withLibrary(open: (flight: typeof import('./flight')) => void): Promise<void> {
  try {
    const [{ Library }, flight] = await loadParts();
    useLibraryParts.setState({ Library });
    open(flight);
  } catch {
    setLibrary({ isOpen: false });
    toast.error('Your boards did not load', { description: 'Check your connection, then reload the page.' });
  }
}

export const openBoardsPage = () => withLibrary(({ openLibrary }) => openLibrary());

const visit = { isNew: true };

export function reopenBoardsPage(): void {
  if (!visit.isNew) return;
  visit.isNew = false;
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (navigation?.type !== 'reload') return;
  void useLibrary.persist?.rehydrate();
  if (useLibrary.getState().isOpen) void withLibrary(({ showPage }) => showPage());
}

export const openBoardsMenu = (opener: Element) => withLibrary(() => openPanel({ kind: 'boards', opener }));
export const openNewBoard = (opener: Element) => withLibrary(() => openPanel({ kind: 'new-board', opener }));
