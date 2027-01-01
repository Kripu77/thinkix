'use client';

import { CollectionsDoc, NO_COLLECTIONS, type CollectionsState } from '@thinkix/collections';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { readSyncAccount } from './synced-boards';

const LOCAL_OWNER = 'local';
const TABLES = [db.collections, db.metadata];
const docs = new Map<string, CollectionsDoc>();

const readOwner = async () => (await readSyncAccount()) ?? LOCAL_OWNER;

async function openDoc(ownerId: string): Promise<CollectionsDoc> {
  const doc = docs.get(ownerId) ?? new CollectionsDoc();
  docs.set(ownerId, doc);
  const stored = await db.collections.get(ownerId);
  if (stored) doc.receive(stored.doc);
  return doc;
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

export async function changeCollections<Result>(apply: (doc: CollectionsDoc) => Result): Promise<Result> {
  return db.transaction('rw', TABLES, async () => {
    const ownerId = await readOwner();
    const doc = await openDoc(ownerId);
    const result = doc.change(() => apply(doc));
    await db.collections.put({ ownerId, doc: doc.encode() }).catch((error) => {
      doc.undo();
      throw error;
    });
    return result;
  });
}

export const undoCollections = () =>
  db.transaction('rw', TABLES, async () => {
    const ownerId = await readOwner();
    const doc = await openDoc(ownerId);
    doc.undo();
    await db.collections.put({ ownerId, doc: doc.encode() });
  });
