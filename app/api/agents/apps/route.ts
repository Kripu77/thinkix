import { z } from 'zod';
import { answer, readBody, requireUserId } from '../answer';
import { disconnectApp } from '../connected-apps';

export const DELETE = (request: Request) =>
  answer(async () => {
    const userId = await requireUserId(request);
    const { id } = await readBody(request, z.object({ id: z.string() }));
    await disconnectApp(userId, id);
  });
