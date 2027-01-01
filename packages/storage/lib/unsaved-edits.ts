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

const leaving: { connection?: IDBDatabase } = {};

// Dexie closes its own connections before a page that can come back is hidden.
db.on('ready', () => {
  if (leaving.connection) return;
  const opening = indexedDB.open(db.name);
  opening.onsuccess = () => {
    leaving.connection = opening.result;
    opening.result.onversionchange = () => {
      leaving.connection = undefined;
      opening.result.close();
    };
  };
}, true);

export const readUnsavedEdits = () => db.edits.toArray();
export const forgetUnsavedEdit = async (boardId: string, keptAt = Infinity) => {
  await db.edits.where({ id: boardId }).filter(({ updatedAt }) => updatedAt <= keptAt).delete();
};

// Dexie commits too late for a page that is closing.
export function keepUnsavedEdit(edit: UnsavedEdit): void {
  const writing = leaving.connection?.transaction('edits', 'readwrite');
  writing?.objectStore('edits').put(edit);
  writing?.commit();
}
