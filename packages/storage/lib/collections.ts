'use client';

import { CollectionsDoc, NO_COLLECTIONS, type CollectionsState } from '@thinkix/collections';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CollectionsDto } from './db';
import { makeRoomFor } from './make-room';
import { readSyncAccount } from './synced-boards';

const LOCAL_OWNER = 'local';
const TABLES = [db.collections, db.metadata];
// Keyed by document, so what one account undoes never reaches the next.
const docs = new Map<string, CollectionsDoc>();

const readOwner = async () => (await readSyncAccount()) ?? LOCAL_OWNER;

function receiveStored(stored: Uint8Array, doc = new CollectionsDoc()): CollectionsDoc {
  try {
    doc.receive(stored);
  } catch (error) {
    console.error('The saved collections are damaged:', error);
  }
  return doc;
}

function openDoc({ docId, doc }: CollectionsDto): CollectionsDoc {
  const opened = receiveStored(doc, docs.get(docId));
  docs.set(docId, opened);
  return opened;
}

const startRow = (ownerId: string): CollectionsDto => ({ ownerId, docId: crypto.randomUUID(), doc: new CollectionsDoc().encode() });

const mergeDocs = (own: Uint8Array, other: Uint8Array) => receiveStored(other, receiveStored(own)).encode();

export const readCollections = () =>
  db.transaction('r', TABLES, async () => {
    const stored = await db.collections.get(await readOwner());
    return stored ? receiveStored(stored.doc).read() : NO_COLLECTIONS;
  });

export function useCollections(): CollectionsState | undefined {
  return useLiveQuery(readCollections);
}

async function edit<Result>(apply: (doc: CollectionsDoc) => Result): Promise<Result> {
  const applied = new Map<CollectionsDoc, Result>();
  try {
    return await makeRoomFor(() =>
      db.transaction('rw', TABLES, async () => {
        const ownerId = await readOwner();
        const row = (await db.collections.get(ownerId)) ?? startRow(ownerId);
        const doc = openDoc(row);
        if (!applied.has(doc)) applied.set(doc, apply(doc));
        await db.collections.put({ ...row, doc: doc.encode(), unsentId: crypto.randomUUID() });
        return applied.get(doc)!;
      }),
    );
  } catch (error) {
    // The open documents have the change that was not saved.
    docs.clear();
    throw error;
  }
}

export const changeCollections = <Result>(apply: (doc: CollectionsDoc) => Result, group?: string) =>
  edit((doc) => doc.change(() => apply(doc), group));

export const undoCollections = () => edit((doc) => doc.undo());

// What was organised before syncing goes to the account, like its boards.
export const giveCollectionsTo = (accountId: string) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      const local = await db.collections.get(LOCAL_OWNER);
      const isOthers = local?.accountId !== undefined && local.accountId !== accountId;
      if (!local || isOthers || (await readSyncAccount()) !== accountId) return;
      const own = await db.collections.get(accountId);
      const doc = own ? mergeDocs(own.doc, local.doc) : local.doc;
      await db.collections.put({ ...local, ...own, ownerId: accountId, doc, unsentId: crypto.randomUUID() });
      await db.collections.delete(LOCAL_OWNER);
    }),
  );

export const keepCollectionsOf = (accountId: string) =>
  makeRoomFor(() =>
    db.transaction('rw', db.collections, async () => {
      const [own, local] = await db.collections.bulkGet([accountId, LOCAL_OWNER]);
      if (!own) return;
      const doc = local ? mergeDocs(own.doc, local.doc) : own.doc;
      await db.collections.put({ ownerId: LOCAL_OWNER, accountId, docId: crypto.randomUUID(), doc });
      await db.collections.delete(accountId);
    }),
  );

export const readCollectionsToSend = (accountId: string) => db.collections.get(accountId);

export const saveCloudCollections = (accountId: string, { version, doc }: { version: string; doc: Uint8Array }, sentId?: string) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      if ((await readSyncAccount()) !== accountId) return;
      const row = (await db.collections.get(accountId)) ?? startRow(accountId);
      const unsentId = row.unsentId === sentId ? undefined : row.unsentId;
      await db.collections.put({ ...row, doc: mergeDocs(row.doc, doc), version, unsentId });
    }),
  );

export const removeSentCollections = (accountId: string) =>
  db.transaction('rw', db.collections, async () => {
    const row = await db.collections.get(accountId);
    if (row && !row.unsentId) await db.collections.delete(accountId);
  });

export function watchUnsentCollections(accountId: string, onUnsent: () => void): () => void {
  const changes = liveQuery(async () => (await db.collections.get(accountId))?.unsentId).subscribe({
    next: (unsentId) => unsentId && onUnsent(),
    error: (error) => console.error('Failed to read the collections:', error),
  });
  return () => changes.unsubscribe();
}
