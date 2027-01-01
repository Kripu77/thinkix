import { changeCollections, undoCollections } from '@thinkix/storage/collections';
import type { CollectionsDoc } from '@thinkix/collections';
import { toast } from '@thinkix/ui';

export const TOAST_ID = 'collections';
const TOAST_MS = 7000;
export const sayNotSaved = () =>
  toast.error('That was not saved', { id: TOAST_ID, description: 'Free up some space on this device, then try again.', action: undefined });
const last: { group?: string; undo?: () => Promise<unknown> } = {};

export const undoLast = async () => {
  const { undo = undoCollections } = last;
  last.undo = undefined;
  toast.dismiss(TOAST_ID);
  await undo().catch(sayNotSaved);
};

export const setUndo = (undo: () => Promise<unknown>) => {
  last.undo = undo;
};

export function offerUndo(words: string, undo?: () => Promise<unknown>): void {
  last.undo = undo;
  toast(words, { id: TOAST_ID, duration: TOAST_MS, description: undefined, action: { label: 'Undo', onClick: undoLast } });
}

export async function change<Result>(words: string, apply: (doc: CollectionsDoc) => Result, group?: string): Promise<Result | undefined> {
  const isOneOfMany = group !== undefined && group === last.group;
  try {
    const { result, canUndo } = await changeCollections(apply, group);
    if (!canUndo) return result;
    last.group = group;
    offerUndo(isOneOfMany ? 'Organised your boards' : words);
    return result;
  } catch {
    sayNotSaved();
  }
}
