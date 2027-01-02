'use client';

import { ThemeColorMode, type PlaitElement, type PlaitTheme } from '@plait/core';
import { BoardDoc, isSameElement } from '@thinkix/collaboration/board-doc';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  addSecondCopy,
  deleteRoomDatabases,
  detachRooms,
  forgetNeverDrawn,
  readNames,
  readOwners,
  rememberDeletedRooms,
  removeBoardRows,
  roomKey,
  ROOM_KEY_PREFIX,
} from './board-rows';
import { db, type BoardDto, type SyncMarkDto, type SyncProblem } from './db';
import { makeRoomFor } from './make-room';

export type SyncMark = SyncMarkDto;

const ACCOUNT_KEY = 'syncAccount';
const DECLINED_KEY = 'syncDeclined';
const TABLES = [db.boards, db.metadata, db.comments, db.syncMarks, db.syncDocs, db.pictures];

const EMPTY_UPDATE_LENGTH = 2;

const canvases = new Map<string, { docId?: string; doc: BoardDoc }>();

export function rememberCanvas(boardId: string, { elements, theme }: BoardDoc['shown']): void {
  for (const [id, { docId }] of canvases) if (!docId) canvases.delete(id);
  const doc = new BoardDoc();
  doc.markShown(elements, theme);
  canvases.set(boardId, { doc });
}

export function markSaved(boardId: string, elements: PlaitElement[], theme?: PlaitTheme): void {
  const canvas = canvases.get(boardId);
  if (canvas && !canvas.docId) canvas.doc.markShown(elements, theme);
}

function readStored(stored: Uint8Array): BoardDoc | undefined {
  try {
    const doc = BoardDoc.from(stored);
    return doc.isSeeded ? doc : undefined;
  } catch {
    return undefined;
  }
}

export const isSameContent = (a: unknown[], b: unknown[]) =>
  a.length === b.length && (a as PlaitElement[]).every((element, index) => isSameElement(element, b[index] as PlaitElement));

export async function readSyncedDrawing(boardId: string): Promise<{ elements: PlaitElement[] } | undefined> {
  const stored = await db.syncDocs.get(boardId);
  const doc = stored && readStored(stored.doc);
  return doc && { elements: doc.read() };
}

// The old picture stays on its card until the new one is drawn.
const redrawPicture = (boardId: string) => db.pictures.update(boardId, { takenFrom: 0, editedAt: 0 });

function openCanvasDoc(row: BoardDto, { docId }: SyncMark, stored: Uint8Array): BoardDoc {
  const canvas = canvases.get(row.id);
  if (canvas?.docId === docId) return canvas.doc;
  const doc = BoardDoc.from(stored);
  const shown = canvas?.doc.shown ?? { elements: row.elements as PlaitElement[], theme: row.theme };
  doc.markShown(shown.elements, shown.theme);
  canvases.set(row.id, { docId, doc });
  return doc;
}

// A tab with older code saves the row and leaves the document behind.
async function keepStrayRow(row: BoardDto, mark: SyncMark, doc: BoardDoc): Promise<void> {
  if (mark.rowUpdatedAt === row.updatedAt || isSameContent(row.elements, doc.read())) return;
  await addSecondCopy({ ...row, ownerId: mark.accountId });
}

async function stopSyncingBoard({ boardId, accountId }: SyncMark): Promise<void> {
  await Promise.all([
    db.syncMarks.delete(boardId),
    db.syncDocs.delete(boardId),
    db.boards.update(boardId, { ownerId: accountId }),
  ]);
}

export async function recordSave(
  row: BoardDto,
  { elements, theme, name, updatedAt }: Partial<BoardDto> & { updatedAt: number },
): Promise<void> {
  const mark = await db.syncMarks.get(row.id);
  if (!mark) return;
  if (!elements && name === undefined && mark.rowUpdatedAt === row.updatedAt) {
    await db.syncMarks.put({ ...mark, rowUpdatedAt: updatedAt });
    return;
  }
  const stored = (await db.syncDocs.get(row.id))?.doc;
  const merged = stored && readStored(stored);
  if (!merged) {
    await stopSyncingBoard(mark);
    return;
  }

  await keepStrayRow(row, mark, merged);
  if (elements) {
    const canvasDoc = openCanvasDoc(row, mark, stored);
    canvasDoc.write(elements as PlaitElement[], theme);
    merged.receive(canvasDoc.encode());
  }
  if (name !== undefined) merged.name = name;

  const doc = merged.encode();
  const isChanged = doc.length !== stored.length || doc.some((byte, index) => byte !== stored[index]);
  if (isChanged) await db.syncDocs.put({ boardId: row.id, doc });
  await db.syncMarks.put({ ...mark, rowUpdatedAt: updatedAt, ...(isChanged && { unsentId: crypto.randomUUID(), problem: undefined }) });
}

export const openSyncedDoc = (boardId: string, leftRoomId?: string) =>
  db.transaction('rw', TABLES, async () => {
    const [row, mark, stored] = await Promise.all([
      db.boards.get(boardId),
      db.syncMarks.get(boardId),
      db.syncDocs.get(boardId),
    ]);
    if (!row || !mark || !stored) return undefined;
    const merged = readStored(stored.doc);
    if (!merged) {
      await stopSyncingBoard(mark);
      return undefined;
    }

    await keepStrayRow(row, mark, merged);
    await db.syncMarks.update(boardId, { rowUpdatedAt: row.updatedAt });
    const link = leftRoomId ? await db.metadata.get(roomKey(leftRoomId)) : undefined;
    const hasLeftRoomBehind = leftRoomId !== undefined && (link?.value !== boardId || link.isDetached === true);
    return { doc: openCanvasDoc(row, mark, stored.doc), hasLeftRoomBehind };
  });

export function watchSyncedDoc(boardId: string, onChange: (doc: Uint8Array) => void): () => void {
  const changes = liveQuery(() => db.syncDocs.get(boardId)).subscribe({
    next: (stored) => stored && onChange(stored.doc),
    error: (error) => console.error('Failed to read a synced board:', error),
  });
  return () => changes.unsubscribe();
}

export function watchBoardNames(onChange: (names: Map<string, string>) => void): () => void {
  const changes = liveQuery(readNames).subscribe({
    next: onChange,
    error: (error) => console.error('Failed to read the list of boards:', error),
  });
  return () => changes.unsubscribe();
}

const readValue = async (key: string) => (await db.metadata.get(key))?.value;

export const readSyncAccount = () => readValue(ACCOUNT_KEY);

export const startSyncing = (accountId: string) =>
  db.transaction('rw', db.metadata, async () => {
    await db.metadata.put({ key: ACCOUNT_KEY, value: accountId });
    await db.metadata.delete(DECLINED_KEY);
  });

export const stopSyncing = () => db.metadata.delete(ACCOUNT_KEY);

export const declineSyncing = (accountId: string) => db.metadata.put({ key: DECLINED_KEY, value: accountId });

async function bringRowUpToDate(boardId: string): Promise<void> {
  const [row, mark, stored] = await Promise.all([db.boards.get(boardId), db.syncMarks.get(boardId), db.syncDocs.get(boardId)]);
  const doc = stored && readStored(stored.doc);
  if (!row || !mark || !doc) return;
  await keepStrayRow(row, mark, doc);
  await db.boards.update(boardId, { elements: doc.read(), theme: doc.theme ?? row.theme });
  await redrawPicture(boardId);
}

export const forgetAccount = (accountId: string) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      const boardIds = await db.syncMarks.where({ accountId }).primaryKeys();
      for (const boardId of boardIds) await bringRowUpToDate(boardId);
      await db.boards.where('id').anyOf(boardIds).modify({ ownerId: accountId });
      await Promise.all([db.syncMarks.bulkDelete(boardIds), db.syncDocs.bulkDelete(boardIds), stopSyncing()]);
    }),
  );

export interface LocalSync {
  accountId?: string;
  declinedId?: string;
  marks: SyncMark[];
}

async function readLocalSync(): Promise<LocalSync> {
  try {
    const [accountId, declinedId, marks] = await Promise.all([
      readSyncAccount(),
      readValue(DECLINED_KEY),
      db.syncMarks.toArray(),
    ]);
    return { accountId, declinedId, marks };
  } catch (error) {
    console.error('Failed to read what is synced:', error);
    return { marks: [] };
  }
}

export const useLocalSync = () => useLiveQuery(readLocalSync);

export const useBoardNames = () => useLiveQuery(readNames);

export const useSyncDocId = (boardId?: string) =>
  useLiveQuery(async () => (boardId ? (await db.syncMarks.get(boardId).catch(() => undefined))?.docId : undefined), [boardId]);

export async function listUnsyncedBoards(accountId: string): Promise<BoardDto[]> {
  const [ids, owners, marked, metadata] = await Promise.all([
    db.boards.toCollection().primaryKeys(),
    readOwners(),
    db.syncMarks.toCollection().primaryKeys(),
    db.metadata.toArray(),
  ]);
  const joined = metadata.filter(({ key, isJoined, isDetached }) => key.startsWith(ROOM_KEY_PREFIX) && isJoined && !isDetached);
  const skipped = new Set([...marked, ...joined.map(({ value }) => value)]);
  const isOwn = (id: string) => (owners.get(id) ?? accountId) === accountId;
  const rows = await db.boards.bulkGet(ids.filter((id) => !skipped.has(id) && isOwn(id)));
  return rows.filter((row) => row !== undefined).filter(({ elements, isLocalOnly }) => elements.length > 0 && !isLocalOnly);
}

export const createSyncedDoc = (accountId: string, boardId: string) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      const row = await db.boards.get(boardId);
      if (!row || (await db.syncMarks.get(boardId)) || (await readSyncAccount()) !== accountId) return;
      const doc = new BoardDoc();
      doc.seedIfNew(row.elements as PlaitElement[], row.theme ?? { themeColorMode: ThemeColorMode.default });
      doc.name = row.name;
      const mark = { boardId, accountId, docId: crypto.randomUUID(), rowUpdatedAt: row.updatedAt };
      if (doc.read().length !== row.elements.length) {
        await db.syncMarks.put({ ...mark, problem: 'invalid' });
        return;
      }
      await db.syncDocs.put({ boardId, doc: doc.encode() });
      await db.syncMarks.put({ ...mark, unsentId: crypto.randomUUID() });
    }),
  );

export const readMarks = (accountId: string) => db.syncMarks.where({ accountId }).toArray();

export const readDocToSend = (accountId: string, boardId: string) =>
  db.transaction('r', TABLES, async () => {
    const [mark, stored, syncAccount] = await Promise.all([
      db.syncMarks.get(boardId),
      db.syncDocs.get(boardId),
      readSyncAccount(),
    ]);
    if (!stored || mark?.accountId !== accountId || syncAccount !== accountId) return undefined;
    return { mark, doc: stored.doc };
  });

export interface Answer {
  version: string;
  serverVector: Uint8Array;
  missing: Uint8Array;
}

export const saveAnswer = (sent: SyncMark, { version, serverVector, missing }: Answer) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      const { boardId } = sent;
      const [row, mark, stored] = await Promise.all([
        db.boards.get(boardId),
        db.syncMarks.get(boardId),
        db.syncDocs.get(boardId),
      ]);
      if (!row || !stored || mark?.docId !== sent.docId) return;
      const merged = BoardDoc.from(stored.doc, missing);
      const { name = row.name } = merged;
      const unsentId = mark.unsentId === sent.unsentId ? undefined : mark.unsentId;
      await db.syncDocs.put({ boardId, doc: merged.encode() });
      await db.syncMarks.put({ ...mark, version, serverVector, unsentId, problem: undefined });
      if (name !== row.name) await db.boards.update(boardId, { name });
      if (missing.length > EMPTY_UPDATE_LENGTH) await redrawPicture(boardId);
    }),
  );

export const saveProblem = (boardId: string, problem: SyncProblem) => db.syncMarks.update(boardId, { problem });

export const forgetDeletion = (boardId: string) => db.syncMarks.delete(boardId);

export const saveCloudBoard = (accountId: string, boardId: string, { docId, doc }: { docId: string; doc: Uint8Array }) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      if ((await readSyncAccount()) !== accountId) throw new Error('Sync stopped');
      const cloud = BoardDoc.from(doc);
      if (!cloud.isSeeded) throw new Error('The synced board is empty');
      const row = await db.boards.get(boardId);
      const elements = cloud.read();
      if (row && !isSameContent(row.elements, elements)) await addSecondCopy(row);

      const now = Date.now();
      const content = { name: cloud.name ?? 'Board', elements, theme: cloud.theme ?? undefined, updatedAt: now, editedAt: now };
      await db.boards.put({ id: boardId, viewport: { zoom: 1 }, createdAt: now, ...row, ...content });
      await detachRooms(boardId);
      await db.syncDocs.put({ boardId, doc });
      await db.syncMarks.put({ boardId, accountId, docId, rowUpdatedAt: now });
      await forgetNeverDrawn();
    }),
  );

export async function removeSentBoard(boardId: string, isDeleted = false): Promise<boolean> {
  const rooms = await db.transaction('rw', TABLES, async () => {
    const [row, mark] = await Promise.all([db.boards.get(boardId), db.syncMarks.get(boardId)]);
    const isSent = row && mark && !mark.unsentId && !mark.problem && mark.rowUpdatedAt === row.updatedAt;
    if (!isSent) return undefined;
    const links = await removeBoardRows(boardId);
    if (isDeleted) await rememberDeletedRooms(links);
    return links;
  });
  if (rooms) deleteRoomDatabases(rooms);
  return rooms !== undefined;
}

export async function listUnsentNames(accountId: string): Promise<string[]> {
  const [marks, names] = await Promise.all([readMarks(accountId), readNames()]);
  return marks.filter(({ unsentId }) => unsentId).flatMap(({ boardId }) => names.get(boardId) ?? []);
}

export const keepDeletedBoard = (boardId: string) =>
  makeRoomFor(() =>
    db.transaction('rw', TABLES, async () => {
      const [row, mark, stored] = await Promise.all([
        db.boards.get(boardId),
        db.syncMarks.get(boardId),
        db.syncDocs.get(boardId),
      ]);
      await Promise.all([db.syncMarks.delete(boardId), db.syncDocs.delete(boardId)]);
      if (!row || !mark) return undefined;
      const doc = stored && readStored(stored.doc);
      if (doc) await keepStrayRow(row, mark, doc);
      const name = `${row.name} (kept here)`;
      const now = Date.now();
      await db.boards.put({ ...row, elements: doc?.read() ?? row.elements, name, isLocalOnly: true, updatedAt: now, editedAt: now });
      return { before: row.name, name };
    }),
  );
