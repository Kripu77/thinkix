import { z } from 'zod';
import { roomIdSchema } from '../../collaboration/room-id';
import { MAX_BOARDS, shareBoards, withdrawRooms } from '../agent-boards';
import { answer, readBody, requireUserId } from '../answer';
import { listConnectedApps } from '../connected-apps';
import { boardNameSchema, personNameSchema } from '../names';

const boardsSchema = z.object({
  boards: z.array(z.object({ roomId: roomIdSchema, name: boardNameSchema })).transform((boards) => boards.slice(0, MAX_BOARDS)),
  personName: personNameSchema,
});

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { boards, personName } = await readBody(request, boardsSchema);
    const agents = await listConnectedApps(userId);
    if (agents.length > 0) await shareBoards(userId, personName, boards);
  });

export const DELETE = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { roomIds } = await readBody(request, z.object({ roomIds: z.array(roomIdSchema) }));
    return { removedIds: await withdrawRooms(userId, roomIds) };
  });
