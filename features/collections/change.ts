import { changeCollections, undoCollections } from '@thinkix/storage/collections';
import type { CollectionsDoc } from '@thinkix/collections';
import { toast } from '@thinkix/ui';

export const TOAST_ID = 'collections';
const TOAST_MS = 7000;
export const sayNotSaved = () =>
  toast.error('That was not saved', { id: TOAST_ID, description: 'Free up some space on this device, then try again.', action: undefined });
const history: (() => Promise<unknown>)[] = [];

export const undoLast = async () => {
  toast.dismiss(TOAST_ID);
  await history.pop()?.().catch(sayNotSaved);
};

export const addToHistory = (undo: () => Promise<unknown>) => void history.push(undo);

export const offerUndo = (words: string) =>
  toast(words, { id: TOAST_ID, duration: TOAST_MS, description: undefined, action: { label: 'Undo', onClick: undoLast } });

export async function change<Result>(words: string, apply: (doc: CollectionsDoc) => Result, group?: string): Promise<Result | undefined> {
  try {
    const { result, isNewStep, isMerged } = await changeCollections(apply, group);
    if (isNewStep) addToHistory(undoCollections);
    if (isNewStep || isMerged) offerUndo(isMerged ? 'Organised your boards' : words);
    return result;
  } catch {
    sayNotSaved();
  }
}
