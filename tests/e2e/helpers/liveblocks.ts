import { createHash } from 'node:crypto';
import type { Page, WebSocketRoute } from '@playwright/test';

export const FAKE_ROOM = 'fake-room';
const COMMENT_CREATED = 402;
const THREAD_UPDATED = 408;
const ROOM_STATE = 104;
const YDOC = 300;
const EMPTY_YDOC = { update: 'AAA=', stateVector: 'AA==' };
const SCOPES = ['room:write', 'comments:write'];

function createToken(uid: string, room: string) {
  const payload = { k: 'acc', uid, perms: { [room]: SCOPES }, iat: 0, exp: 4_000_000_000 };
  return `h.${Buffer.from(JSON.stringify(payload)).toString('base64')}.s`;
}

type Comment = { id: string; threadId: string; userId: string; metadata: object; [key: string]: unknown };
type Thread = { id: string; resolved: boolean; metadata: Record<string, unknown>; comments: Comment[]; [key: string]: unknown };

/** The shared room `/?room=${FAKE_ROOM}`, empty at first, that answers like Liveblocks and never reaches it. */
export async function fakeLiveblocks(page: Page) {
  const threads: Thread[] = [];
  const room = { threads, isRefusing: false, addThread };
  let socket: WebSocketRoute | undefined;
  let userId = '';

  const announce = (type: number, threadId: string) => socket?.send(JSON.stringify({ type, threadId }));

  function addThread(id: string, authorName: string, text: string, metadata: object, extra: Partial<Thread> = {}) {
    const createdAt = new Date().toISOString();
    const stamps = { roomId: FAKE_ROOM, createdAt, updatedAt: createdAt };
    const body = { version: 1, content: [{ type: 'paragraph', children: [{ text }] }] };
    threads.push({
      type: 'thread', id, ...stamps, resolved: false, metadata: { ...metadata },
      comments: [{ type: 'comment', id: `cm_${id}`, threadId: id, userId: authorName, ...stamps, body, metadata: { authorName }, reactions: [], attachments: [] }],
      ...extra,
    });
  }

  await page.route('**/api/collaboration/auth', (route) => {
    const user = route.request().postDataJSON();
    userId = `anon_${createHash('sha256').update(user.userSecret).digest('hex')}`;
    return route.fulfill({ json: { token: createToken(userId, user.room) } });
  });
  await page.routeWebSocket(/liveblocks\.io/, (ws) => {
    socket = ws;
    ws.send(JSON.stringify({ type: ROOM_STATE, actor: 1, nonce: 'n', scopes: SCOPES, users: {}, meta: {} }));
    ws.onMessage((message) => {
      if (message === 'ping') return ws.send('pong');
      for (const { type } of JSON.parse(String(message))) {
        if (type === YDOC) ws.send(JSON.stringify({ type: YDOC, ...EMPTY_YDOC, isSync: true }));
      }
    });
  });
  await page.route(/https:\/\/[^/]*liveblocks\.io\//, async (route) => {
    const request = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (request.method() === 'OPTIONS') return reply({});

    const [, threadId, action, commentId] = /\/thread(?:s|-with-notification)\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(new URL(request.url()).pathname) ?? [];
    const thread = threads.find(({ id }) => id === threadId);
    if (request.method() === 'GET') {
      if (thread) return reply({ thread });
      const listing = threadId === 'delta' ? { deletedThreads: [], deletedInboxNotifications: [], deletedSubscriptions: [] } : {};
      const meta = { nextCursor: null, requestedAt: new Date().toISOString(), permissionHints: {} };
      return reply({ data: threads, inboxNotifications: [], subscriptions: [], ...listing, meta });
    }
    if (room.isRefusing) return reply({ message: 'Refused' }, 403);

    const body = request.postDataJSON();
    const now = new Date().toISOString();
    const stamps = { roomId: FAKE_ROOM, createdAt: now, updatedAt: now };
    const toComment = (input: object, id: string) =>
      ({ type: 'comment', threadId: id, userId, ...stamps, reactions: [], attachments: [], metadata: {}, ...input }) as unknown as Comment;

    if (!threadId) {
      const created: Thread = { type: 'thread', id: body.id, ...stamps, resolved: false, metadata: body.metadata, comments: [toComment(body.comment, body.id)] };
      threads.push(created);
      return reply(created);
    }
    if (!thread) return reply({}, 404);
    if (action?.startsWith('mark-as')) {
      thread.resolved = action === 'mark-as-resolved';
      announce(THREAD_UPDATED, threadId);
      return reply({});
    }
    if (request.method() === 'DELETE') {
      thread.comments = thread.comments.filter(({ id }) => id !== commentId);
      if (thread.comments.length === 0) threads.splice(threads.indexOf(thread), 1);
      return reply({});
    }
    const existing = thread.comments.find(({ id }) => id === commentId);
    if (existing) return reply(Object.assign(existing, { body: body.body, editedAt: now }));
    const comment = toComment(body, threadId);
    thread.comments.push(comment);
    announce(COMMENT_CREATED, threadId);
    return reply(comment);
  });

  return room;
}
