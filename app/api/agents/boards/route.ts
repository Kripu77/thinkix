import { z } from 'zod';
import { roomIdSchema } from '../../collaboration/room-id';
import { turnOffBoard, turnOnBoard } from '../agent-boards';
import { answer, readBody, requireUserId } from '../answer';
import { boardNameSchema, personNameSchema } from '../names';

const boardSchema = z.object({
  roomId: roomIdSchema,
  name: boardNameSchema,
  personName: personNameSchema,
});

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    await turnOnBoard({ userId, ...(await readBody(request, boardSchema)) });
  });

export const DELETE = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { id } = await readBody(request, z.object({ id: z.string() }));
    await turnOffBoard(userId, id);
  });
