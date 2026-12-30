import type { z } from 'zod';
import { isSignInReady, readPerson } from '../auth/auth';
import { isMcpReady } from '../mcp/is-mcp-ready';
import { AgentRefusal, logFailure } from './refusal';

export async function answer(handle: () => Promise<object | void>): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    if (!isMcpReady()) throw new AgentRefusal('Agents are not set up on this server.', 404);
    return Response.json((await handle()) ?? {}, { headers });
  } catch (error) {
    if (error instanceof AgentRefusal) return Response.json({ error: error.message }, { status: error.status, headers });
    logFailure('request', error);
    return Response.json({ error: 'Something went wrong. Try again.' }, { status: 500, headers });
  }
}

export async function requireUserId(request: Request): Promise<string> {
  const person = isSignInReady() && (await readPerson(request, ''));
  if (!person || person.plan === 'guest') throw new AgentRefusal('Sign in first.', 401);
  return person.userId;
}

export async function readBody<Schema extends z.ZodType>(request: Request, schema: Schema): Promise<z.infer<Schema>> {
  const { data } = schema.safeParse(await request.json().catch(() => null));
  if (data === undefined) throw new AgentRefusal('That request was not understood.');
  return data;
}
