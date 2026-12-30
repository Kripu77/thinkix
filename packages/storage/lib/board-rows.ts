import Dexie from 'dexie';
import { ThemeColorMode, type PlaitElement, type PlaitTheme, type Viewport } from '@plait/core';
import { findFreeName } from '@thinkix/shared';
import { db, type BoardDto, type MetadataDto } from './db';

export interface Board {
  id: string;
  name: string;
  elements: PlaitElement[];
  viewport: Viewport;
  theme: PlaitTheme;
  createdAt: number;
  updatedAt: number;
}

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

export async function createFreeName(base: string): Promise<string> {
  return findFreeName(base, new Set((await db.boards.toArray()).map(({ name }) => name)));
}

export async function addSecondCopy(row: BoardDto): Promise<void> {
  const now = Date.now();
  await db.boards.add({ ...row, id: crypto.randomUUID(), name: await createFreeName(row.name), createdAt: now, updatedAt: now });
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
  const [rows, metadata, marks] = await Promise.all([db.boards.toArray(), db.metadata.toArray(), db.syncMarks.toArray()]);
  const owners = new Map(marks.map((mark) => [mark.boardId, mark.accountId]));
  const boards = rows.filter(({ id, ownerId = owners.get(id) ?? accountId }) => ownerId === accountId);
  const names = new Map(boards.map(({ id, name }) => [id, name]));
  const deleted = metadata.filter(({ key }) => key.startsWith(DELETED_ROOM_PREFIX)).map(({ key }) => key.slice(DELETED_ROOM_PREFIX.length));
  const own = metadata
    .filter(({ key, isJoined }) => key.startsWith(ROOM_KEY_PREFIX) && !isJoined)
    .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0));
  const attached = own.filter(({ value, isDetached }) => names.has(value) && !isDetached);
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
  ]);
  if ((await db.boards.count()) === 0) await db.boards.add(createEmptyBoard('My Board'));
  return rooms;
}

export function deleteRoomDatabases(rooms: MetadataDto[]): void {
  for (const { key } of rooms) {
    void Dexie.delete(getRoomDatabaseName(key.slice(ROOM_KEY_PREFIX.length))).catch(() => {});
  }
}
