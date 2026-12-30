import { z } from 'zod';
import { roomIdSchema } from '../../collaboration/room-id';
import { turnOffBoard, turnOnBoard } from '../agent-boards';
import { answer, readBody, requireUserId } from '../answer';

const nameSchema = z.string().transform((name) => name.replace(/[\s\0]+/g, ' ').trim().slice(0, 200));
const boardSchema = z.object({
  roomId: roomIdSchema,
  name: nameSchema.transform((name) => name || 'Untitled'),
  personName: nameSchema.transform((name) => name.slice(0, 60) || 'Someone'),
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
