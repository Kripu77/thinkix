import { hasConnectedApps } from '../agents/connected-apps';
import { answer } from './answer';
import { listBoards, readCollectionsVersion } from './store';

export const GET = (request: Request) =>
  answer(request, async (person) => {
    const [boards, hasAgents, collectionsVersion] = await Promise.all([
      listBoards(person),
      hasConnectedApps(person.userId),
      readCollectionsVersion(person),
    ]);
    return Response.json({ boards, hasAgents, collectionsVersion });
  });
