import { hasConnectedApps } from '../agents/connected-apps';
import { answer } from './answer';
import { listBoards } from './store';

export const GET = (request: Request) =>
  answer(request, async (person) => {
    const [boards, hasAgents] = await Promise.all([listBoards(person), hasConnectedApps(person.userId)]);
    return Response.json({ boards, hasAgents });
  });
