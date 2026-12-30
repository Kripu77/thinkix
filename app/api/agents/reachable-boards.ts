import { listAgentBoards, makeSharedBoard } from './agent-boards';
import { boardNameSchema, formatTime } from './names';
import { openRoom, readLastOpened, type Place } from './place';
import { listSyncedBoards, makeSyncedBoard } from './synced-boards';

export interface ReachableBoard {
  id: string;
  name: string;
  kind: string;
  personName: string;
  roomId?: string;
  open: () => Place;
}

export async function listReachableBoards(userId: string): Promise<ReachableBoard[]> {
  const [shared, synced] = await Promise.all([listAgentBoards(userId), listSyncedBoards(userId)]);
  return [...shared.map((board) => ({ ...board, kind: 'shared', open: () => openRoom(board.roomId) })), ...synced];
}

export async function makeBoard(userId: string, asked: string): Promise<string> {
  const name = boardNameSchema.parse(asked);
  return (await makeSyncedBoard(userId, name)) ?? makeSharedBoard(userId, name);
}

export async function tellCopiesApart(boards: ReachableBoard[]): Promise<ReachableBoard[]> {
  const privateNames = new Set(boards.filter(({ roomId }) => !roomId).map(({ name }) => name));
  return Promise.all(
    boards.map(async (board) => {
      const openedAt = board.roomId && privateNames.has(board.name) && (await readLastOpened(board.roomId));
      return openedAt ? { ...board, kind: `shared, last opened ${formatTime(openedAt)}` } : board;
    }),
  );
}
