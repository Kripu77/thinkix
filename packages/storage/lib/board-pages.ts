'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import type { BoardMetadata } from './board-rows';
import { BOARD_LIST_INDEX, db } from './db';

type ListKey = [updatedAt: number, id: string, name: string, createdAt: number];
export type BoardCursor = [updatedAt: number, id: string];

export interface BoardPage {
  items: BoardMetadata[];
  next?: BoardCursor;
}

const readKeys = (limit: number, [updatedAt, id]: BoardCursor) =>
  db.boards.where(BOARD_LIST_INDEX).below([updatedAt, id]).reverse().limit(limit).keys() as unknown as Promise<ListKey[]>;

export async function readBoardPage(
  limit: number,
  cursor: BoardCursor = [Infinity, ''],
  isWanted: (board: BoardMetadata) => boolean = () => true,
): Promise<BoardPage> {
  const keys = await readKeys(limit, cursor);
  const items = keys.map(([updatedAt, id, name, createdAt]) => ({ id, name, createdAt, updatedAt })).filter(isWanted);
  if (keys.length < limit) return { items };
  const [updatedAt, id] = keys[limit - 1];
  if (items.length === limit) return { items, next: [updatedAt, id] };
  const rest = await readBoardPage(limit - items.length, [updatedAt, id], isWanted);
  return { ...rest, items: [...items, ...rest.items] };
}

const readListVersion = async () => {
  const [count, newest] = await Promise.all([db.boards.count(), db.boards.orderBy(BOARD_LIST_INDEX).reverse().limit(1).keys()]);
  return `${count}:${newest}`;
};

export const useListVersion = () => useLiveQuery(readListVersion);
