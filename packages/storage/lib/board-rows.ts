import Dexie from 'dexie';
import { ThemeColorMode, type PlaitElement, type PlaitTheme, type Viewport } from '@plait/core';
import { findFreeName } from '@thinkix/shared';
import { BOARD_LIST_INDEX, db, type BoardDto, type MetadataDto } from './db';

export interface Board {
  id: string;
  name: string;
  elements: PlaitElement[];
  viewport: Viewport;
  theme: PlaitTheme;
  createdAt: number;
  updatedAt: number;
}

export type BoardMetadata = Pick<Board, 'id' | 'name' | 'createdAt' | 'updatedAt'>;

export const ROOM_KEY_PREFIX = 'room:';
const DELETED_ROOM_PREFIX = 'deleted-room:';
export const getRoomDatabaseName = (roomId: string) => `thinkix-room-${roomId}`;
export const roomKey = (roomId: string) => ROOM_KEY_PREFIX + roomId;

export function createEmptyBoard(name: string): Board {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    elements: [],
    viewport: { zoom: 1 },
    theme: { themeColorMode: ThemeColorMode.default },
    createdAt: now,
    updatedAt: now,
  };
}

export const readEditTime = ({ editedAt, updatedAt }: BoardDto) => editedAt ?? updatedAt;

export const toBoard = (row: BoardDto): Board => ({
  ...row,
  elements: row.elements as PlaitElement[],
  theme: row.theme ?? { themeColorMode: ThemeColorMode.default },
});

const NEVER_DRAWN_KEY = 'neverDrawnBoardId';

export async function addBoardIfNone(): Promise<string | undefined> {
  return (await db.boards.count()) === 0 ? db.boards.add(createEmptyBoard('My Board')) : undefined;
}

export async function addFirstBoard(): Promise<void> {
  const id = await addBoardIfNone();
  if (id) await db.metadata.put({ key: NEVER_DRAWN_KEY, value: id });
}

export const readNeverDrawnId = async () => (await db.metadata.get(NEVER_DRAWN_KEY))?.value;

export const forgetNeverDrawn = () => db.metadata.delete(NEVER_DRAWN_KEY);

export async function isNewBrowser(): Promise<boolean> {
  return (await readNeverDrawnId()) !== undefined && (await db.chats.count()) === 0;
}

export async function listBoards(): Promise<BoardMetadata[]> {
  const keys = (await db.boards.orderBy(BOARD_LIST_INDEX).keys()) as unknown as [number, string, string, number][];
  const boards = keys.map(([updatedAt, id, name, createdAt]) => ({ id, name, createdAt, updatedAt }));
  return boards.sort((a, b) => a.createdAt - b.createdAt);
}

export async function readNames(): Promise<Map<string, string>> {
  return new Map((await listBoards()).map(({ id, name }) => [id, name]));
}

export async function readOwners(): Promise<Map<string, string>> {
  const keys = (await db.boards.orderBy('[id+ownerId]').keys()) as unknown as [string, string][];
  return new Map(keys);
}

export async function createFreeName(base: string): Promise<string> {
  const names = await readNames();
  return findFreeName(base, new Set(names.values()));
}

export async function addSecondCopy(row: BoardDto): Promise<void> {
  const now = Date.now();
  await db.boards.add({ ...row, id: crypto.randomUUID(), name: await createFreeName(row.name), createdAt: now, updatedAt: now, editedAt: now });
}

export async function findRooms(boardId: string): Promise<MetadataDto[]> {
  const metadata = await db.metadata.toArray();
  return metadata.filter(({ key, value }) => value === boardId && key.startsWith(ROOM_KEY_PREFIX));
}

interface OwnRooms {
  boards: { roomId: string; name: string }[];
  oldRoomIds: string[];
}

const toRoomId = ({ key }: MetadataDto) => key.slice(ROOM_KEY_PREFIX.length);

export async function sortOwnRooms(accountId: string): Promise<OwnRooms> {
  const [names, owners, metadata, marks] = await Promise.all([
    readNames(),
    readOwners(),
    db.metadata.toArray(),
    db.syncMarks.toArray(),
  ]);
  const syncOwners = new Map(marks.map((mark) => [mark.boardId, mark.accountId]));
  const isOwn = (boardId: string) => (owners.get(boardId) ?? syncOwners.get(boardId) ?? accountId) === accountId;
  const deleted = metadata.filter(({ key }) => key.startsWith(DELETED_ROOM_PREFIX)).map(({ key }) => key.slice(DELETED_ROOM_PREFIX.length));
  const own = metadata
    .filter(({ key, isJoined }) => key.startsWith(ROOM_KEY_PREFIX) && !isJoined)
    .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0));
  const attached = own.filter(({ value, isDetached }) => names.has(value) && isOwn(value) && !isDetached);
  const newest = attached.filter((room) => attached.find(({ value }) => value === room.value) === room);
  return {
    boards: newest.map((room) => ({ roomId: toRoomId(room), name: names.get(room.value)! })),
    oldRoomIds: [...own.filter((room) => !newest.includes(room)).map(toRoomId), ...deleted],
  };
}

// Kept until the server hears of it, so deleting offline still counts.
export const rememberDeletedRooms = (rooms: MetadataDto[]) =>
  db.metadata.bulkPut(rooms.map((room) => ({ key: DELETED_ROOM_PREFIX + toRoomId(room), value: '' })));

export const forgetDeletedRooms = (roomIds: string[]) => db.metadata.bulkDelete(roomIds.map((id) => DELETED_ROOM_PREFIX + id));

export async function detachRooms(boardId: string, exceptKey?: string): Promise<void> {
  const closed = (await findRooms(boardId)).filter(
    ({ key, isUnfilled, isDetached }) => !isUnfilled && !isDetached && key !== exceptKey,
  );
  await db.metadata.bulkPut(closed.map((room) => ({ ...room, isDetached: true as const })));
}

export async function removeBoardRows(boardId: string): Promise<MetadataDto[]> {
  const rooms = await findRooms(boardId);
  await Promise.all([
    db.boards.delete(boardId),
    db.metadata.bulkDelete(rooms.map(({ key }) => key)),
    db.comments.where({ boardId }).delete(),
    db.syncMarks.delete(boardId),
    db.syncDocs.delete(boardId),
    db.pictures.delete(boardId),
    forgetNeverDrawn(),
  ]);
  await addBoardIfNone();
  return rooms;
}

export function deleteRoomDatabases(rooms: MetadataDto[]): void {
  for (const { key } of rooms) {
    void Dexie.delete(getRoomDatabaseName(key.slice(ROOM_KEY_PREFIX.length))).catch(() => {});
  }
}
