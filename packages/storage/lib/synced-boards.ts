'use client';

import { ThemeColorMode, type PlaitElement, type PlaitTheme } from '@plait/core';
import { BoardDoc, isSameElement } from '@thinkix/collaboration/board-doc';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { addSecondCopy, deleteRoomDatabases, detachRooms, rememberDeletedRooms, removeBoardRows, roomKey, ROOM_KEY_PREFIX } from './board-rows';
import { db, type BoardDto, type SyncMarkDto, type SyncProblem } from './db';

export type SyncMark = SyncMarkDto;

const ACCOUNT_KEY = 'syncAccount';
const DECLINED_KEY = 'syncDeclined';
const TABLES = [db.boards, db.metadata, db.comments, db.syncMarks, db.syncDocs];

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

const isSameContent = (a: unknown[], b: unknown[]) =>
  a.length === b.length && (a as PlaitElement[]).every((element, index) => isSameElement(element, b[index] as PlaitElement));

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

async function readBoardNames(): Promise<Map<string, string>> {
  const byName = db.boards.orderBy('name');
  const [ids, names] = await Promise.all([byName.primaryKeys(), byName.keys()]);
  return new Map(ids.map((id, index) => [id, names[index] as string]));
}

export function watchBoardNames(onChange: (names: Map<string, string>) => void): () => void {
  const changes = liveQuery(readBoardNames).subscribe({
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
}

export const forgetAccount = (accountId: string) =>
  db.transaction('rw', TABLES, async () => {
    const boardIds = await db.syncMarks.where({ accountId }).primaryKeys();
    for (const boardId of boardIds) await bringRowUpToDate(boardId);
    await db.boards.where('id').anyOf(boardIds).modify({ ownerId: accountId });
    await Promise.all([db.syncMarks.bulkDelete(boardIds), db.syncDocs.bulkDelete(boardIds), stopSyncing()]);
  });

export interface LocalSync {
  accountId?: string;
  declinedId?: string;
  marks: SyncMark[];
  names: Map<string, string>;
}

async function readLocalSync(): Promise<LocalSync> {
  try {
    const [accountId, declinedId, marks, names] = await Promise.all([
      readSyncAccount(),
      readValue(DECLINED_KEY),
      db.syncMarks.toArray(),
      readBoardNames(),
    ]);
    return { accountId, declinedId, marks, names };
  } catch (error) {
    console.error('Failed to read what is synced:', error);
    return { marks: [], names: new Map() };
  }
}

export const useLocalSync = () => useLiveQuery(readLocalSync);

export const useSyncDocId = (boardId?: string) =>
  useLiveQuery(async () => (boardId ? (await db.syncMarks.get(boardId).catch(() => undefined))?.docId : undefined), [boardId]);

export async function listUnsyncedBoards(accountId: string): Promise<BoardDto[]> {
  const [ids, marked, metadata] = await Promise.all([
    db.boards.toCollection().primaryKeys(),
    db.syncMarks.toCollection().primaryKeys(),
    db.metadata.toArray(),
  ]);
  const joined = metadata.filter(({ key, isJoined, isDetached }) => key.startsWith(ROOM_KEY_PREFIX) && isJoined && !isDetached);
  const skipped = new Set([...marked, ...joined.map(({ value }) => value)]);
  const rows = await db.boards.bulkGet(ids.filter((id) => !skipped.has(id)));
  return rows
    .filter((row) => row !== undefined)
    .filter(({ elements, isLocalOnly, ownerId = accountId }) => elements.length > 0 && !isLocalOnly && ownerId === accountId);
}

export const createSyncedDoc = (accountId: string, boardId: string) =>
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
  });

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
  });

export const saveProblem = (boardId: string, problem: SyncProblem) => db.syncMarks.update(boardId, { problem });

export const forgetDeletion = (boardId: string) => db.syncMarks.delete(boardId);

export const saveCloudBoard = (accountId: string, boardId: string, { docId, doc }: { docId: string; doc: Uint8Array }) =>
  db.transaction('rw', TABLES, async () => {
    if ((await readSyncAccount()) !== accountId) throw new Error('Sync stopped');
    const cloud = BoardDoc.from(doc);
    if (!cloud.isSeeded) throw new Error('The synced board is empty');
    const row = await db.boards.get(boardId);
    const elements = cloud.read();
    if (row && !isSameContent(row.elements, elements)) await addSecondCopy(row);

    const now = Date.now();
    const content = { name: cloud.name ?? 'Board', elements, theme: cloud.theme ?? undefined, updatedAt: now };
    await db.boards.put({ id: boardId, viewport: { zoom: 1 }, createdAt: now, ...row, ...content });
    await detachRooms(boardId);
    await db.syncDocs.put({ boardId, doc });
    await db.syncMarks.put({ boardId, accountId, docId, rowUpdatedAt: now });
  });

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
  const [marks, names] = await Promise.all([readMarks(accountId), readBoardNames()]);
  return marks.filter(({ unsentId }) => unsentId).flatMap(({ boardId }) => names.get(boardId) ?? []);
}

export const keepDeletedBoard = (boardId: string) =>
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
    await db.boards.put({ ...row, elements: doc?.read() ?? row.elements, name, isLocalOnly: true, updatedAt: Date.now() });
    return { before: row.name, name };
  });
