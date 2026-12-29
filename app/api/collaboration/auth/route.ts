import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Liveblocks } from '@liveblocks/node';

const FIELD_FORMATS = {
  // Liveblocks treats `*` as a wildcard, so a loose room name could grant access to every room.
  room: /^[\w-]{1,128}$/,
  userSecret: /^[\da-f-]{36}$/,
  userName: /\S/,
  userColor: /^#[\da-f]{6}$/i,
};
const MAX_NAME_LENGTH = 50;

type AuthRequest = Record<keyof typeof FIELD_FORMATS, string>;

function isAuthRequest(body: unknown): body is AuthRequest {
  return Object.entries(FIELD_FORMATS).every(([field, format]) => {
    const value = (body as Record<string, unknown> | null)?.[field];
    return typeof value === 'string' && format.test(value);
  });
}

// Everyone in a room sees the ids, so only the secret behind one may claim it.
function toPublicId(secret: string) {
  return `anon_${createHash('sha256').update(secret).digest('hex')}`;
}

export async function POST(request: NextRequest) {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ error: 'Add LIVEBLOCKS_SECRET_KEY to the server’s .env.local, then restart it.' }, { status: 501 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!isAuthRequest(body)) {
    return NextResponse.json({ error: 'Invalid room or user' }, { status: 400 });
  }

  try {
    const session = new Liveblocks({ secret }).prepareSession(toPublicId(body.userSecret), {
      userInfo: { name: body.userName.slice(0, MAX_NAME_LENGTH), color: body.userColor },
    });
    session.allow(body.room, session.FULL_ACCESS);
    const { status, body: token } = await session.authorize();
    return new NextResponse(token, { status });
  } catch (error) {
    console.error('Liveblocks auth error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
