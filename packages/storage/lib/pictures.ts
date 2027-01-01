'use client';

import type { Viewport } from '@plait/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBoards, readEditTime, toBoard, type Board } from './board-rows';
import { db, type PictureDto } from './db';
import { isStorageFull, makeRoomFor } from './make-room';
import { readSyncedDrawing } from './synced-boards';

export { isStorageFull };

export type BoardToDraw = Board & { editedAt: number; syncedVersion?: string };

const readSyncedVersion = async (id: string) => (await db.syncMarks.get(id))?.version;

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
  if (isSame) return undefined;
  const syncedVersion = await readSyncedVersion(id);
  return { ...toBoard(row), ...(await readSyncedDrawing(id)), editedAt, syncedVersion };
}

export const savePicture = ({ id, updatedAt, editedAt, syncedVersion }: BoardToDraw, picture?: Pick<PictureDto, 'blob' | 'frame' | 'paper'>) =>
  makeRoomFor(() =>
    db.transaction('rw', db.boards, db.syncMarks, db.pictures, async () => {
      const isKept = !isStorageFull() && (await db.boards.where({ id }).count()) > 0;
      if (!isKept) return;
      const isCurrent = (await readSyncedVersion(id)) === syncedVersion;
      await db.pictures.put({ boardId: id, takenFrom: isCurrent ? updatedAt : 0, editedAt: isCurrent ? editedAt : 0, ...picture });
    }),
  ).catch((error) => console.error('A board picture was not saved:', error));

export interface Landing {
  frame: NonNullable<PictureDto['frame']>;
  viewport: Viewport;
  paper?: string;
}

async function readLanding(boardId: string): Promise<Landing | undefined> {
  const [picture, board] = await Promise.all([db.pictures.get(boardId), db.boards.get(boardId)]);
  return picture?.frame && board && { frame: picture.frame, viewport: board.viewport, paper: picture.paper };
}

export const useLanding = (boardId: string) => useLiveQuery(() => readLanding(boardId), [boardId]);

export const usePicture = (boardId: string) => useLiveQuery(async () => ({ blob: (await db.pictures.get(boardId))?.blob }), [boardId]);
