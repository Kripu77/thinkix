import type { PlaitElement, PlaitTheme } from '@plait/core';
import { useBoardStore } from '@thinkix/storage';
import { changeCollections } from '@thinkix/storage/collections';
import { toast } from '@thinkix/ui';
import posthog from 'posthog-js';
import { loadBoard } from '@/features/templates/load-board';
import { closePanel } from './store';
import { growNewBoard, readBox } from './flight';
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

const moveNewBoard = (id: string, collectionId: string) =>
  changeCollections((doc) => doc.moveBoards([id], collectionId)).catch(() => toast.error(`The board is not in its ${ONE}`, { description: 'Free up some space on this device, then move it there.' }));

const run = { isMaking: false };

async function readElements({ file, elements }: Start): Promise<PlaitElement[] | undefined> {
  return file ? loadBoard(file) : (elements as PlaitElement[] | undefined);
}

async function make({ start, name, collectionId, sheet, theme }: NewBoardWish): Promise<void> {
  const elements = await readElements(start).catch(() => null);
  if (elements === null) {
    toast.error('This template did not load', { description: 'Check your connection, then try again.' });
    return;
  }
  const from = readBox(sheet);
  const content = elements && { elements: structuredClone(elements), theme };
  try {
    const { id } = await useBoardStore.getState().createBoard(name, content);
    if (collectionId) await moveNewBoard(id, collectionId);
    closePanel();
    growNewBoard({ boardId: id, from, picture: start.picture, isToFit: elements !== undefined });
    posthog.capture('board_created', { board_id: id });
    if (elements) posthog.capture('template_used', { template: start.file ?? 'own', purpose: 'create' });
  } catch (error) {
    posthog.captureException(error);
    toast.error('The board was not created', { description: 'This browser could not save it.' });
  }
}

export async function createNewBoard(wish: NewBoardWish): Promise<void> {
  if (run.isMaking) return;
  run.isMaking = true;
  await make(wish).finally(() => {
    run.isMaking = false;
  });
}
