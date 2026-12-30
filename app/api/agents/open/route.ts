import { z } from 'zod';
import { findAgentBoard } from '../agent-boards';
import { answer, readBody, requireUserId } from '../answer';

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { id } = await readBody(request, z.object({ id: z.string() }));
    return findAgentBoard(userId, id);
  });
