import type { PlaitElement, PlaitTheme } from '@plait/core';
import { useBoardStore } from '@thinkix/storage';
import { changeCollections, undoCollections } from '@thinkix/storage/collections';
import { toast } from '@thinkix/ui';
import posthog from 'posthog-js';
import { loadBoard } from '@/features/templates/load-board';
import { addToHistory, TOAST_ID } from './change';
import { growNewBoard, readBox } from './flight';
import { useLibrary } from './store';
import { ONE } from './words';

export interface Start {
  id: string;
  name: string;
  file?: string;
  picture?: string;
  elements?: unknown[];
}

interface NewBoardWish {
  start: Start;
  name: string;
  collectionId?: string;
  sheet: Element;
  theme?: PlaitTheme;
}

const moveNewBoard = (id: string, collectionId: string) => {
  toast.dismiss(TOAST_ID);
  return changeCollections((doc) => doc.moveBoards([id], collectionId))
    .then(() => addToHistory(undoCollections))
    .catch(() => toast.error(`The board is not in its ${ONE}`, { description: 'Free up some space on this device, then move it there.' }));
};

const run: { wish?: NewBoardWish; isMaking?: boolean } = {};
const readPanel = () => useLibrary.getState().panel;

export async function createNewBoard(wish: NewBoardWish): Promise<void> {
  const { start, name, collectionId, sheet, theme } = wish;
  run.wish = wish;
  const panel = readPanel();
  const elements = start.file ? await loadBoard(start.file).catch(() => null) : (start.elements as PlaitElement[] | undefined);
  if (!panel || readPanel() !== panel || run.wish !== wish || run.isMaking) return;
  if (elements === null) {
    toast.error('This template did not load', { description: 'Check your connection, then try again.' });
    return;
  }
  const from = readBox(sheet);
  run.isMaking = true;
  const content = elements && { elements: structuredClone(elements), theme };
  try {
    const { id } = await useBoardStore.getState().createBoard(name, content);
    if (collectionId) await moveNewBoard(id, collectionId);
    growNewBoard({ boardId: id, from, picture: start.picture, isToFit: elements !== undefined });
    posthog.capture('board_created', { board_id: id });
    if (elements) posthog.capture('template_used', { template: start.file ?? 'own', purpose: 'create' });
  } catch (error) {
    posthog.captureException(error);
    toast.error('The board was not created', { description: 'This browser could not save it.' });
  } finally {
    run.isMaking = false;
  }
}
