import { IndexeddbPersistence } from 'y-indexeddb';
import * as Y from 'yjs';

interface BrowserCopyEvents {
  onLoad: () => void;
  onLost: () => void;
}

export function keepBrowserCopy(databaseName: string, ydoc: Y.Doc, { onLoad, onLost }: BrowserCopyEvents): () => void {
  const copy = new Y.Doc();
  const storage = new IndexeddbPersistence(databaseName, copy);

  const store = (update: Uint8Array) => {
    try {
      Y.applyUpdate(copy, update);
    } catch {
      drop();
    }
  };
  const stop = () => {
    ydoc.off('update', store);
    void storage.destroy().catch(() => {});
  };
  const drop = () => {
    stop();
    onLost();
  };

  storage.on('synced', () => {
    for (const event of ['abort', 'close', 'versionchange']) storage.db?.addEventListener(event, drop);
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(copy), storage);
    onLoad();
    ydoc.on('update', store);
    store(Y.encodeStateAsUpdate(ydoc));
  });
  // Nothing else tells us that the browser refused the database.
  storage.get('').catch(drop);

  return stop;
}
