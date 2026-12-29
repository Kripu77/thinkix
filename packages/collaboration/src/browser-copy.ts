import { IndexeddbPersistence } from 'y-indexeddb';
import * as Y from 'yjs';

interface BrowserCopyEvents {
  /** The kept changes are in the document, and new ones will be kept. */
  onLoad: () => void;
  /** The browser stopped keeping changes, or never could. */
  onLost: () => void;
}

/** Keeps the document in IndexedDB until the returned function is called. */
export function keepBrowserCopy(databaseName: string, ydoc: Y.Doc, { onLoad, onLost }: BrowserCopyEvents): () => void {
  // A write that throws breaks off the Yjs event it runs in, so the copy has a document of its own.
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
  // The only sign that the browser refused to open the database.
  storage.get('').catch(drop);

  return stop;
}
