'use client';

import { CollectionsDoc, NO_COLLECTIONS, type CollectionsState } from '@thinkix/collections';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CollectionsDto } from './db';
import { readSyncAccount } from './synced-boards';

const LOCAL_OWNER = 'local';
const TABLES = [db.collections, db.metadata];
// Keyed by document, so what one account undoes never reaches the next.
const docs = new Map<string, CollectionsDoc>();

const readOwner = async () => (await readSyncAccount()) ?? LOCAL_OWNER;

function openDoc({ docId, doc }: Pick<CollectionsDto, 'docId' | 'doc'>): CollectionsDoc {
  const opened = docs.get(docId) ?? new CollectionsDoc();
  docs.set(docId, opened);
  opened.receive(doc);
  return opened;
}

const startRow = (ownerId: string): CollectionsDto => ({ ownerId, docId: crypto.randomUUID(), doc: new CollectionsDoc().encode() });

function mergeDocs(...updates: Uint8Array[]): Uint8Array {
  const merged = new CollectionsDoc();
  updates.forEach((update) => merged.receive(update));
  return merged.encode();
}

export const readCollections = () =>
  db.transaction('r', TABLES, async () => {
    const stored = await db.collections.get(await readOwner());
    if (!stored) return NO_COLLECTIONS;
    const doc = new CollectionsDoc();
    doc.receive(stored.doc);
    return doc.read();
  });

export function useCollections(): CollectionsState | undefined {
  return useLiveQuery(readCollections);
}

const edit = <Result>(apply: (doc: CollectionsDoc) => Result) =>
  db.transaction('rw', TABLES, async () => {
    const ownerId = await readOwner();
    const row = (await db.collections.get(ownerId)) ?? startRow(ownerId);
    const doc = openDoc(row);
    const result = apply(doc);
    await db.collections.put({ ...row, doc: doc.encode(), unsentId: crypto.randomUUID() }).catch((error) => {
      docs.delete(row.docId);
      throw error;
    });
    return result;
  });

export const changeCollections = <Result>(apply: (doc: CollectionsDoc) => Result, group?: string): Promise<Result> =>
  edit((doc) => doc.change(() => apply(doc), group));

export const undoCollections = () => edit((doc) => doc.undo());

// What was organised before syncing goes to the account, like its boards.
export const giveCollectionsTo = (accountId: string) =>
  db.transaction('rw', TABLES, async () => {
    const local = await db.collections.get(LOCAL_OWNER);
    if (!local || (await readSyncAccount()) !== accountId) return;
    const own = await db.collections.get(accountId);
    const doc = own ? mergeDocs(own.doc, local.doc) : local.doc;
    await db.collections.put({ ...local, ...own, ownerId: accountId, doc, unsentId: crypto.randomUUID() });
    await db.collections.delete(LOCAL_OWNER);
  });

export const readCollectionsToSend = (accountId: string) => db.collections.get(accountId);

export const saveCloudCollections = (accountId: string, { version, doc }: { version: string; doc: Uint8Array }, sentId?: string) =>
  db.transaction('rw', TABLES, async () => {
    if ((await readSyncAccount()) !== accountId) return;
    const row = (await db.collections.get(accountId)) ?? startRow(accountId);
    const unsentId = row.unsentId === sentId ? undefined : row.unsentId;
    await db.collections.put({ ...row, doc: mergeDocs(row.doc, doc), version, unsentId });
  });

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
