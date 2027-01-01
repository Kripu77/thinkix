import { randomUUID } from 'node:crypto';
import { ThemeColorMode } from '@plait/core';
import type { CollectionsSource } from '@thinkix/board-tools/folders/places';
import { BoardDoc } from '@thinkix/collaboration/board-doc';
import { CollectionsDoc } from '@thinkix/collections';
import * as Y from 'yjs';
import { findPerson } from '../auth/auth';
import { connectDatabase } from '../db/client';
import { isProOpen } from '../plan/is-pro-open';
import { Refusal, type Reason } from '../refusal';
import { exchangeBoard, listBoards, mergeCollections, readBoard, readCollections, type Pro } from '../sync/store';
import { formatTime } from './names';
import { hash, type Place } from './place';
import type { ReachableBoard } from './reachable-boards';
import { SaveRefused } from './refusal';

export const GONE = 'This board was deleted, or it is not synced any more.';
const REFUSALS: Partial<Record<Reason, string>> = {
  'not-found': GONE,
  deleted: GONE,
  'other-document': GONE,
  'too-big': 'A private board can be up to 4 MB, and this would go past that. Nothing was saved.',
  full: 'This person’s synced boards are out of room. Nothing was saved.',
};
const NOTHING_KNOWN = Y.encodeStateVector(new Y.Doc());

async function attempt<Result>(work: Promise<Result>): Promise<Result> {
  try {
    return await work;
  } catch (error) {
    throw error instanceof Refusal ? new SaveRefused(REFUSALS[error.reason]) : error;
  }
}

function openSynced(person: Pro, { id, docId }: { id: string; docId: string }): Place {
  return {
    key: hash(`synced:${person.userId}/${id}`),
    async load() {
      const { doc } = await attempt(readBoard(person, id));
      return BoardDoc.from(doc);
    },
    async save(update) {
      await attempt(exchangeBoard(person, id, { docId, update, vector: NOTHING_KNOWN }));
    },
    announceDrawing: async () => {},
    announce: async () => {},
    readComments: () => null,
  };
}

async function findProPerson(userId: string): Promise<Pro | undefined> {
  const person = isProOpen() ? await findPerson(userId) : undefined;
  return person?.plan === 'pro' ? person : undefined;
}

async function listKept(person: Pro) {
  const kept = (await listBoards(person, connectDatabase())).filter(({ isDeleted }) => !isDeleted);
  return kept.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function listSyncedBoards(userId: string): Promise<ReachableBoard[]> {
  const person = await findProPerson(userId);
  if (!person) return [];
  return (await listKept(person)).map((board) => ({
    id: board.id,
    name: board.name,
    kind: `private, last changed ${formatTime(board.updatedAt)}`,
    personName: '',
    open: () => openSynced(person, board),
  }));
}

export async function makeSyncedBoard(userId: string, name: string): Promise<string | undefined> {
  const person = await findProPerson(userId);
  if (!person || (await listKept(person)).length === 0) return undefined;
  const doc = new BoardDoc();
  doc.seedIfNew([], { themeColorMode: ThemeColorMode.default });
  doc.name = name;
  const board = { id: randomUUID(), docId: randomUUID() };
  await openSynced(person, board).save(doc.encode());
  return board.id;
}

interface OpenCollections {
  source: CollectionsSource;
  save: () => Promise<void>;
}

export async function openCollections(userId: string): Promise<OpenCollections | undefined> {
  const person = await findProPerson(userId);
  if (!person) return undefined;
  const doc = new CollectionsDoc();
  const stored = await readCollections(person, connectDatabase());
  if (stored) doc.receive(stored.doc);
  return {
    source: { read: async () => doc.read(), change: async (_, apply) => doc.change(() => apply(doc)).result },
    async save() {
      await attempt(mergeCollections(person, doc.encode()));
    },
  };
}
