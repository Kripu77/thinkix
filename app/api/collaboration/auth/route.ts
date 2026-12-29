import { NextRequest, NextResponse } from 'next/server';
import { Liveblocks } from '@liveblocks/node';
import { z } from 'zod';
import { resolveVisitor } from '../../visitor';

// Liveblocks treats `*` as a wildcard, so a loose room name could grant access to every room.
const requestSchema = z.object({ room: z.string().regex(/^[\w-]{1,128}$/) });

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  if (!secret) return refuse(501, 'Add LIVEBLOCKS_SECRET_KEY to the server’s .env.local, then restart it.');

  const visitor = resolveVisitor(request);
  if (!visitor) return refuse(501, 'Set VISITOR_SECRET, at least 32 characters, on the server.');

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, 'Invalid room');

  try {
    const session = new Liveblocks({ secret }).prepareSession(visitor.id);
    session.allow(parsed.data.room, session.FULL_ACCESS);
    const { status, body: token } = await session.authorize();
    return new NextResponse(token, { status, headers: { 'Set-Cookie': visitor.setCookie } });
  } catch (error) {
    console.error('Liveblocks auth error:', error);
    return refuse(500, 'Internal server error');
  }
}
