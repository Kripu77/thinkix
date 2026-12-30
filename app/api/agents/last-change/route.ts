import { answer, readBody } from '../answer';
import { askedPlaceSchema, openAskedPlace } from '../asked-place';
import { requireRedis } from '../change-board';
import { readChange } from '../last-change';

export const POST = (request: Request) =>
  answer(async () => {
    const place = await openAskedPlace(request, await readBody(request, askedPlaceSchema));
    const change = await readChange(requireRedis(), place);
    if (!change) return { change: null };
    const { id, appName, at, addedCount, changedCount, removedCount } = change;
    return { change: { id, appName, at, addedCount, changedCount, removedCount } };
  });
