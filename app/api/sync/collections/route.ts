import { Refusal } from '../../refusal';
import { answer, requirePro, sendBytes } from '../answer';
import { MAX_COLLECTIONS_BYTES, mergeCollections, readCollections } from '../store';

export const GET = (request: Request) =>
  answer(request, async (person) => {
    const stored = await readCollections(person);
    if (!stored) throw new Refusal('not-found');
    return sendBytes(stored.version, stored.doc);
  });

export const POST = (request: Request) =>
  answer(request, async (person) => {
    const pro = requirePro(person);
    const update = new Uint8Array(await request.arrayBuffer());
    if (update.byteLength > MAX_COLLECTIONS_BYTES) throw new Refusal('too-big');
    const { version, doc } = await mergeCollections(pro, update);
    return sendBytes(version, doc);
  });
