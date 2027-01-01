'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import type { BoardMetadata } from './board-rows';
import { BOARD_LIST_INDEX, db } from './db';

type ListKey = [updatedAt: number, id: string, name: string, createdAt: number];
export type BoardCursor = [updatedAt: number, id: string];

const SMALLEST_READ = 200;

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
  const amount = Math.max(limit, SMALLEST_READ);
  const keys = await readKeys(amount, cursor);
  const wanted = keys.map(([updatedAt, id, name, createdAt]) => ({ id, name, createdAt, updatedAt })).filter(isWanted);
  const isLast = keys.length < amount;
  if (wanted.length > limit || (wanted.length === limit && !isLast)) {
    const items = wanted.slice(0, limit);
    const { updatedAt, id } = items[limit - 1];
    return { items, next: [updatedAt, id] };
  }
  if (isLast) return { items: wanted };
  const [updatedAt, id] = keys[amount - 1];
  const rest = await readBoardPage(limit - wanted.length, [updatedAt, id], isWanted);
  return { ...rest, items: [...wanted, ...rest.items] };
}

const readListVersion = async () => {
  const [count, newest] = await Promise.all([db.boards.count(), db.boards.orderBy(BOARD_LIST_INDEX).reverse().limit(1).keys()]);
  return `${count}:${newest}`;
};

export const useListVersion = () => useLiveQuery(readListVersion);
