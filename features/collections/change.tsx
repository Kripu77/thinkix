import { ArrowUUpLeftIcon } from '@phosphor-icons/react';
import { changeCollections, undoCollections } from '@thinkix/storage/collections';
import type { CollectionsDoc } from '@thinkix/collections';
import { toast } from '@thinkix/ui';

export const TOAST_ID = 'collections';
const TOAST_MS = 7000;
export const sayNotSaved = () =>
  toast.error('That was not saved', { id: TOAST_ID, description: 'Free up some space on this device, then try again.', action: undefined });
type Undo = () => Promise<unknown>;
const history: Undo[] = [];

const undoStep: Undo = async () => ((await undoCollections()) ? undefined : 'That was already changed on another device or tab');

function giveUp(): void {
  history.length = 0;
  sayNotSaved();
}

export async function undoLast(): Promise<void> {
  const undo = history.pop();
  if (!undo) return;
  try {
    const words = await undo();
    if (typeof words === 'string') toast(words, { id: TOAST_ID, action: undefined });
    else toast.dismiss(TOAST_ID);
  } catch {
    giveUp();
  }
}

export const addToHistory = (undo: Undo = undoStep) => void history.push(undo);

export const offerUndo = (words: string) =>
  toast(words, {
    id: TOAST_ID,
    duration: TOAST_MS,
    description: undefined,
    action: {
      label: (
        <>
          <ArrowUUpLeftIcon />
          Undo
        </>
      ),
      onClick: (event) => {
        event.preventDefault();
        void undoLast();
      },
    },
  });

// What the person did in between splits what one reply changed.
const splitGroup = (group: string) => `${group}/${history.filter((undo) => undo !== undoStep).length}`;

export async function change<Result>(words: string, apply: (doc: CollectionsDoc) => Result, group?: string): Promise<Result | undefined> {
  try {
    const { result, isNewStep, isMerged } = await changeCollections(apply, group && splitGroup(group));
    if (isNewStep) addToHistory();
    if (isNewStep || isMerged) offerUndo(isMerged ? 'Organised your boards' : words);
    return result;
  } catch {
    giveUp();
  }
}
