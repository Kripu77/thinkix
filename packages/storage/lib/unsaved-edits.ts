import Dexie, { type Table } from 'dexie';
import type { PlaitElement } from '@plait/core';
import type { Board } from './board-rows';

interface UnsavedEdit extends Pick<Board, 'id' | 'viewport' | 'theme' | 'updatedAt'> {
  elements: PlaitElement[];
  roomId?: string;
}

// In the boards' database this write waits for a running save and is lost.
const db = new Dexie('thinkix-unsaved-edits') as Dexie & { edits: Table<UnsavedEdit, string> };
db.version(1).stores({ edits: 'id' });

export const readUnsavedEdits = () => db.edits.toArray();
export const forgetUnsavedEdit = (boardId: string) => db.edits.delete(boardId);

// Dexie commits too late for a page that is closing.
export function keepUnsavedEdit(edit: UnsavedEdit): void {
  if (!db.isOpen()) return;
  const writing = db.backendDB().transaction('edits', 'readwrite');
  writing.objectStore('edits').put(edit);
  writing.commit();
}
