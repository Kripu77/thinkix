import { z } from 'zod';
import { roomIdSchema } from '../../collaboration/room-id';
import { answer, readBody } from '../answer';
import { undoLastChange } from '../change-board';
import { openRoom } from '../place';

const undoSchema = z.object({ roomId: roomIdSchema, changeId: z.uuid() });

export const POST = (request: Request) =>
  answer(async () => {
    const { roomId, changeId } = await readBody(request, undoSchema);
    return undoLastChange(openRoom(roomId), changeId);
  });
