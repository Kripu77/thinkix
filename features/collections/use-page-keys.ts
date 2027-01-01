import { useEffect } from 'react';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { isField, isShortcut } from '@/features/board/utils/keyboard';
import { undoLast } from './change';
import { closeLibrary, openLibrary } from './flight';
import { clearPicked, clearSearch, openPanel, setLibrary, showView, useLibrary } from './store';
import { findNeighbour } from './find-neighbour';
import { useCloudBoards } from './use-boards';

const CARD = '[data-open]';
const TILE = '[data-go]';
const HEAD_HEIGHT = 56;

interface PageKeysOptions {
  isDragging: boolean;
  pick: (id: string, withRange: boolean) => void;
  readAllIds: () => Promise<string[]>;
}

const findAll = (selector: string) => [...document.querySelectorAll<HTMLElement>(`[data-library-page] ${selector}`)];

const isBelowHead = (element: Element) => element.getBoundingClientRect().top > HEAD_HEIGHT;

function isInPopover({ target }: Event): boolean {
  const popover = target instanceof Element && target.closest('[role=dialog], [role=menu]');
  return popover instanceof Element && !popover.matches('[data-library-page]');
}

function moveFocus(key: string): boolean {
  const focused = document.activeElement as HTMLElement | null;
  if (focused?.matches('body, [data-library-page]')) {
    const cards = findAll(CARD);
    (cards.find(isBelowHead) ?? cards[0] ?? findAll(TILE)[0])?.focus();
    return true;
  }
  const kind = [CARD, TILE].find((selector) => focused?.matches(selector));
  if (!focused || !kind) return false;
  const beyond = (kind === TILE && key === 'ArrowDown' && findAll(CARD)[0]) || (kind === CARD && key === 'ArrowUp' && findAll(TILE)[0]);
  (findNeighbour(findAll(kind), focused, key) ?? (beyond || undefined))?.focus();
  return true;
}

function goBack(): void {
  const { pickedIds, query, tagIds, view } = useLibrary.getState();
  if (pickedIds.length > 0) clearPicked();
  else if (query || tagIds.length > 0) clearSearch();
  else if (view) showView();
  else closeLibrary();
}

export function usePageKeys({ isDragging, pick, readAllIds }: PageKeysOptions): void {
  const cloudBoards = useCloudBoards();
  const hasPanel = useLibrary((state) => state.panel !== undefined);
  const isLeaving = useLibrary((state) => state.flight?.isToBoard === true);

  const handleKeyDown = (event: KeyboardEvent) => {
    const isSearching = event.target instanceof Element && event.target.matches('[data-search]');
    if (event.isComposing || isInPopover(event) || (isField(event.target) && !isSearching)) return;
    if (isLeaving) return void (event.key === 'b' && openLibrary());
    if (event.key === 'Escape') return goBack();
    if (isSearching || event.altKey) return;
    if (event.metaKey || event.ctrlKey) {
      const isUndo = isShortcut('mod+z', event);
      if (!isUndo && event.key !== 'a') return;
      event.preventDefault();
      if (isUndo) return void undoLast();
      void readAllIds().then((pickedIds) => setLibrary({ pickedIds }));
      return;
    }
    if (event.key.startsWith('Arrow')) {
      if (moveFocus(event.key)) event.preventDefault();
      return;
    }

    const { pickedIds } = useLibrary.getState();
    const card = document.activeElement?.closest<HTMLElement>('[data-card]');
    const id = card?.dataset.card;
    const ids = pickedIds.length > 0 || !id ? pickedIds : [id];
    const openFinder = (kind: 'move' | 'tag') => {
      const button = document.querySelector(`[data-panel=${kind}]`);
      const opener = button ?? card?.querySelector(CARD);
      const point = button ? undefined : card?.querySelector('[data-more]')?.getBoundingClientRect();
      if (opener) openPanel({ kind, boardIds: ids, opener, point });
    };
    const keys: Record<string, (() => void) | false | undefined> = {
      b: closeLibrary,
      '/': () => document.querySelector<HTMLElement>('[data-search]')?.focus(),
      n: () => openPanel({ kind: 'new-board', opener: document.querySelector('[data-new-board]')! }),
      m: ids.length > 0 && (() => openFinder('move')),
      t: ids.length > 0 && (() => openFinder('tag')),
      z: () => void undoLast(),
      ' ': document.activeElement?.matches(CARD) && id !== undefined && (() => pick(id, event.shiftKey)),
      F2: id !== undefined && !cloudBoards.some((board) => board.id === id) && (() => setLibrary({ renaming: { boardId: id } })),
    };
    const run = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!run) return;
    event.preventDefault();
    run();
  };
  useWindowKeys(handleKeyDown, { isOff: hasPanel || isDragging, capture: true });

  useEffect(() => {
    // Space also presses a focused button when it is let go.
    const keepFromPressing = (event: KeyboardEvent) => {
      if (event.key === ' ' && event.target instanceof Element && event.target.matches(CARD)) event.preventDefault();
    };
    window.addEventListener('keyup', keepFromPressing);
    return () => window.removeEventListener('keyup', keepFromPressing);
  }, []);
}
