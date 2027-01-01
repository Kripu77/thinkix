'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { listBoards, readEditTime, toBoard, type Board } from './board-rows';
import { db } from './db';
import { isStorageFull, makeRoomFor } from './make-room';
import { readSyncedDrawing } from './synced-boards';

export type BoardToDraw = Board & { editedAt: number };

async function findOldPictures(): Promise<string[]> {
  if (isStorageFull()) return [];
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
  return isSame ? undefined : { ...toBoard(row), ...(await readSyncedDrawing(id)), editedAt };
}

export const savePicture = ({ id, updatedAt, editedAt }: BoardToDraw, blob?: Blob) =>
  makeRoomFor(() =>
    db.transaction('rw', db.boards, db.pictures, async () => {
      const isKept = !isStorageFull() && (await db.boards.where({ id }).count()) > 0;
      if (isKept) await db.pictures.put({ boardId: id, takenFrom: updatedAt, editedAt, blob });
    }),
  );

export const usePicture = (boardId: string) => useLiveQuery(async () => ({ blob: (await db.pictures.get(boardId))?.blob }), [boardId]);
