import { z } from 'zod';
import { roomIdSchema } from '../collaboration/room-id';
import { requireUserId } from './answer';
import { openRoom, type Place } from './place';
import { AgentRefusal } from './refusal';
import { GONE, listSyncedBoards } from './synced-boards';

export const askedPlaceSchema = z.union([z.object({ roomId: roomIdSchema }), z.object({ boardId: z.string() })]);

export async function openAskedPlace(request: Request, asked: z.infer<typeof askedPlaceSchema>): Promise<Place> {
  if ('roomId' in asked) return openRoom(asked.roomId);
  const boards = await listSyncedBoards(await requireUserId(request));
  const board = boards.find(({ id }) => id === asked.boardId);
  if (!board) throw new AgentRefusal(GONE, 404);
  return board.open();
}
