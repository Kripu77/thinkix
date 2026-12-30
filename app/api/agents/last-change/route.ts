import { z } from 'zod';
import { roomIdSchema } from '../../collaboration/room-id';
import { answer, readBody } from '../answer';
import { requireRedis } from '../change-board';
import { readChange } from '../last-change';
import { openRoom } from '../place';

export const POST = (request: Request) =>
  answer(async () => {
    const { roomId } = await readBody(request, z.object({ roomId: roomIdSchema }));
    const change = await readChange(requireRedis(), openRoom(roomId));
    if (!change) return { change: null };
    const { id, appName, at, addedCount, changedCount, removedCount } = change;
    return { change: { id, appName, at, addedCount, changedCount, removedCount } };
  });
