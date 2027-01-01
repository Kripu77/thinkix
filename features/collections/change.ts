import { changeCollections, undoCollections } from '@thinkix/storage';
import type { CollectionsDoc } from '@thinkix/collections';
import { toast } from '@thinkix/ui';

export const TOAST_ID = 'collections';
const TOAST_MS = 7000;

export const undoLast = async () => {
  toast.dismiss(TOAST_ID);
  await undoCollections();
};

export async function change<Result>(words: string, apply: (doc: CollectionsDoc) => Result): Promise<Result | undefined> {
  try {
    const result = await changeCollections(apply);
    toast(words, { id: TOAST_ID, duration: TOAST_MS, description: undefined, action: { label: 'Undo', onClick: undoLast } });
    return result;
  } catch {
    toast.error('That was not saved', { id: TOAST_ID, description: 'Free up some space on this device, then try again.' });
    return undefined;
  }
}
