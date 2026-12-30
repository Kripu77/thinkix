import { z } from 'zod';
import { roomIdSchema } from '../collaboration/room-id';
import { listAgentBoards } from './agent-boards';
import { answer, readBody, requireUserId } from './answer';
import { listConnectedApps } from './connected-apps';

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { roomId } = await readBody(request, z.object({ roomId: roomIdSchema.optional() }));
    const [boards, apps] = await Promise.all([listAgentBoards(userId), listConnectedApps(userId)]);
    return { boards: boards.map((board) => ({ id: board.id, name: board.name, isOpen: board.roomId === roomId })), apps };
  });
