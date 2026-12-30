import { answer } from './answer';
import { listBoards } from './store';

export const GET = (request: Request) =>
  answer(request, async (person) => Response.json({ boards: await listBoards(person) }));
