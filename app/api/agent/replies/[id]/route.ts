import { UI_MESSAGE_STREAM_HEADERS } from 'ai';
import { z } from 'zod';
import { resolveVisitor } from '../../../visitor';
import { readReply, stopReply } from '../../reply-store';

export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

async function resolveReply(request: Request, { params }: Context) {
  const { id } = await params;
  const visitor = resolveVisitor(request);
  return visitor && z.uuid().safeParse(id).success ? { visitorId: visitor.id, id } : undefined;
}

const NOT_FOUND = { status: 404 };

/** Never counted: reading a reply again costs nothing at Anthropic. */
export async function GET(request: Request, context: Context) {
  const reply = await resolveReply(request, context);
  const stream = reply && (await readReply(reply.visitorId, reply.id));
  if (!stream) return new Response(null, NOT_FOUND);
  return new Response(stream.pipeThrough(new TextEncoderStream()), { headers: UI_MESSAGE_STREAM_HEADERS });
}

export async function DELETE(request: Request, context: Context) {
  const reply = await resolveReply(request, context);
  if (!reply) return new Response(null, NOT_FOUND);
  await stopReply(reply.visitorId, reply.id);
  return new Response(null, { status: 204 });
}
