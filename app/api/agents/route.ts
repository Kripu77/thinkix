import { z } from 'zod';
import { roomIdSchema } from '../collaboration/room-id';
import { listAgentBoards } from './agent-boards';
import { answer, readBody, requireUserId } from './answer';
import { listConnectedApps } from './connected-apps';

export const POST = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { roomIds } = await readBody(request, z.object({ roomIds: z.array(roomIdSchema) }));
    const [boards, apps] = await Promise.all([listAgentBoards(userId), listConnectedApps(userId)]);
    const known = new Set(roomIds);
    return {
      boards: boards.map(({ id, name, roomId }) => ({ id, name, ...(known.has(roomId) && { roomId }) })),
      apps,
    };
  });
