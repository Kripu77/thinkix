import { z } from 'zod';
import { answer, readBody } from '../answer';
import { askedPlaceSchema, openAskedPlace } from '../asked-place';
import { undoLastChange } from '../change-board';

const undoSchema = askedPlaceSchema.and(z.object({ changeId: z.uuid() }));

export const POST = (request: Request) =>
  answer(async () => {
    const { changeId, ...asked } = await readBody(request, undoSchema);
    return undoLastChange(await openAskedPlace(request, asked), changeId);
  });
