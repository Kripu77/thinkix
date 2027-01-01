import { useBoardStore } from '@thinkix/storage';
import { readCollections } from '@thinkix/storage/collections';
import { COLLECTION_WORDS, type Collection, type Tag } from '@thinkix/collections';
import { toast } from '@thinkix/ui';
import posthog from 'posthog-js';
import { openBoard } from '@/features/sync/open-board';
import { useSyncStore } from '@/features/sync/sync-store';
import { addToHistory, change, offerUndo, sayNotSaved, TOAST_ID } from './change';
import { clearPicked, setLibrary, useLibrary } from './store';
import { countBoards } from './words';

export const findBoardName = (id: string) =>
  [...useBoardStore.getState().boards, ...useSyncStore.getState().cloudBoards].find((board) => board.id === id)?.name || 'Untitled';

export const sayWhich = (ids: string[]) => (ids.length === 1 ? `“${findBoardName(ids[0])}”` : countBoards(ids.length));

export const findTaken = <Entry extends Tag>(entries: Entry[], name: string, exceptId?: string) =>
  entries.find((entry) => entry.id !== exceptId && entry.name.toLowerCase() === name.trim().toLowerCase());

export async function moveBoards(ids: string[], collectionId?: string): Promise<void> {
  const { collections, collectionOf } = await readCollections();
  const moving = ids.filter((id) => collectionOf.get(id) !== collectionId);
  clearPicked();
  if (moving.length === 0) return;
  const nameOf = (id?: string) => collections.find((collection) => collection.id === id)?.name;
  const from = moving.length > 1 ? `their ${COLLECTION_WORDS.many}` : nameOf(collectionOf.get(moving[0]));
  const words = collectionId ? `Moved ${sayWhich(moving)} to ${nameOf(collectionId)}` : `Took ${sayWhich(moving)} out of ${from}`;
  await change(words, (doc) => doc.moveBoards(moving, collectionId));
}

export async function tagBoards(ids: string[], tag: Tag, isOn: boolean): Promise<void> {
  const words = isOn ? `Tagged ${sayWhich(ids)} ${tag.name}` : `Took ${tag.name} off ${sayWhich(ids)}`;
  await change(words, (doc) => doc.tagBoards(ids, tag.id, isOn));
}

export const tagWithNew = (ids: string[], name: string) =>
  change(`Tagged ${sayWhich(ids)} ${name}`, (doc) => doc.tagBoards(ids, doc.addTag({ name }), true));

export async function addCollection(look: Partial<Collection> & { name: string }, boardIds: string[] = []): Promise<void> {
  clearPicked();
  await change(boardIds.length > 0 ? `Moved ${sayWhich(boardIds)} to ${look.name}` : `Made ${look.name}`, (doc) =>
    doc.moveBoards(boardIds, doc.addCollection(look)),
  );
}

export const editCollection = ({ id, name }: Collection, look: Partial<Collection>) =>
  change(look.name ? `Renamed to ${look.name}` : `Changed ${name}`, (doc) => doc.editCollection(id, look));

export async function deleteCollection({ id, name }: Collection, count: number): Promise<void> {
  const rest = count === 1 ? ' Its board is still in All boards.' : ` Its ${count} boards are still in All boards.`;
  if (useLibrary.getState().view === id) setLibrary({ view: undefined });
  await change(`Deleted ${name}.${count > 0 ? rest : ''}`, (doc) => doc.removeCollection(id));
}

export const editTag = ({ id, name }: Tag, look: Partial<Tag>) =>
  change(look.name ? `Renamed to ${look.name}` : `Changed ${name}`, (doc) => doc.editTag(id, look));

export const deleteTag = ({ id, name }: Tag) => change(`Deleted the tag ${name}`, (doc) => doc.removeTag(id));

export async function renameBoard(id: string, name: string): Promise<void> {
  const { renameBoard: save } = useBoardStore.getState();
  const before = findBoardName(id);
  try {
    await save(id, name);
    posthog.capture('board_renamed', { board_id: id });
    addToHistory(() => save(id, before));
    offerUndo(`Renamed to ${name}`);
  } catch {
    sayNotSaved();
  }
}

export async function deleteBoard(id: string): Promise<void> {
  try {
    await useBoardStore.getState().deleteBoard(id);
    posthog.capture('board_deleted', { board_id: id });
    addToHistory(async () => toast('A deleted board cannot come back', { id: TOAST_ID, action: undefined }));
    toast('Deleted the board', { id: TOAST_ID, action: undefined });
  } catch {
    toast.error('The board was not deleted', { id: TOAST_ID, action: undefined });
  }
}

export function switchTo(board: { id: string; name: string }): Promise<void> {
  posthog.capture('board_switched', { board_id: board.id });
  return openBoard(board);
}
