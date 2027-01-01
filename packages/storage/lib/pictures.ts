'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { listBoards, readEditTime, toBoard, type Board } from './board-rows';
import { db } from './db';

export type BoardToDraw = Board & { editedAt: number };

const storage = { isFull: false };

export const isStorageFull = (error: unknown) =>
  error instanceof Error && (error.name === 'QuotaExceededError' || (error as { inner?: Error }).inner?.name === 'QuotaExceededError');

export async function makeRoomForBoards(): Promise<boolean> {
  storage.isFull = true;
  const hadPictures = (await db.pictures.count()) > 0;
  await db.pictures.clear();
  return hadPictures;
}

async function findOldPictures(): Promise<string[]> {
  if (storage.isFull) return [];
  const taken = (await db.pictures.orderBy('[boardId+takenFrom]').keys()) as unknown as [string, number][];
  const takenFrom = new Map(taken);
  const boards = (await listBoards()).filter(({ id, updatedAt }) => takenFrom.get(id) !== updatedAt);
  return boards.sort((a, b) => b.updatedAt - a.updatedAt).map(({ id }) => id);
}

export const useOldPictures = () => useLiveQuery(findOldPictures);

export async function readBoardToDraw(id: string): Promise<BoardToDraw | undefined> {
  const row = await db.boards.get(id);
  if (!row) return undefined;
  const editedAt = readEditTime(row);
  const isSame = (await db.pictures.get(id))?.editedAt === editedAt;
  if (isSame) await db.pictures.update(id, { takenFrom: row.updatedAt });
  return isSame ? undefined : { ...toBoard(row), editedAt };
}

export const savePicture = ({ id, updatedAt, editedAt }: BoardToDraw, blob?: Blob) =>
  db
    .transaction('rw', db.boards, db.pictures, async () => {
      const isKept = (await db.boards.where({ id }).count()) > 0;
      if (isKept) await db.pictures.put({ boardId: id, takenFrom: updatedAt, editedAt, blob });
    })
    .catch(async (error) => {
      if (!isStorageFull(error)) throw error;
      await makeRoomForBoards();
    });

export const usePicture = (boardId: string) => useLiveQuery(async () => ({ blob: (await db.pictures.get(boardId))?.blob }), [boardId]);
