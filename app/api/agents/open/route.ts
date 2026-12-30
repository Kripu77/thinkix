import { z } from 'zod';
import { answer, readBody, requireUserId } from '../answer';
import { listReachableBoards } from '../reachable-boards';
import { AgentRefusal } from '../refusal';

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { id } = await readBody(request, z.object({ id: z.string() }));
    const board = (await listReachableBoards(userId)).find((reachable) => reachable.id === id);
    if (!board) throw new AgentRefusal('This board isn’t yours, or your agents can’t use it any more.', 404);
    return { id, name: board.name, roomId: board.roomId };
  });
