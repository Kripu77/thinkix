import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { z } from 'zod';
import { Refusal } from '../../../refusal';
import { answer, requirePro } from '../../answer';
import { deleteBoard, exchangeBoard, MAX_BOARD_BYTES, readBoard, type BoardChange } from '../../store';

type Context = { params: Promise<{ id: string }> };

const idSchema = z.string().regex(/^[\w-]{1,64}$/);
const docIdSchema = z.uuid();

async function readId({ params }: Context): Promise<string> {
  const id = idSchema.safeParse((await params).id);
  if (!id.success) throw new Refusal('not-found');
  return id.data;
}

async function readChange(request: Request): Promise<BoardChange> {
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength > MAX_BOARD_BYTES) throw new Refusal('too-big');
  try {
    const decoder = decoding.createDecoder(body);
    return {
      docId: docIdSchema.parse(decoding.readVarString(decoder)),
      update: decoding.readVarUint8Array(decoder),
      vector: decoding.readVarUint8Array(decoder),
    };
  } catch {
    throw new Refusal('invalid');
  }
}

function sendBytes(text: string, ...parts: Uint8Array[]): Response {
  const encoder = encoding.createEncoder();
  encoding.writeVarString(encoder, text);
  for (const part of parts) encoding.writeVarUint8Array(encoder, part);
  return new Response(encoding.toUint8Array(encoder) as BodyInit, { headers: { 'Content-Type': 'application/octet-stream' } });
}

export const GET = (request: Request, context: Context) =>
  answer(request, async (person) => {
    const { docId, doc } = await readBoard(person, await readId(context));
    return sendBytes(docId, doc);
  });

export const POST = (request: Request, context: Context) =>
  answer(request, async (person) => {
    const pro = requirePro(person);
    const { version, vector, missing } = await exchangeBoard(pro, await readId(context), await readChange(request));
    return sendBytes(version, vector, missing);
  });

export const DELETE = (request: Request, context: Context) =>
  answer(request, async (person) => {
    await deleteBoard(person, await readId(context));
    return new Response(null, { status: 204 });
  });
