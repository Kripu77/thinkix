import { answer } from './answer';
import { listConnections } from './store';

export const GET = (request: Request) =>
  answer(request, async ({ userId }) => Response.json({ connections: await listConnections(userId) }));
