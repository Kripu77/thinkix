import { expect, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test';

const FAKE_ROOM = 'fake-room';
const PAGE_SIZE = 50;
const THREAD_METADATA_UPDATED = 401;
const COMMENT_CREATED = 402;
const COMMENT_EDITED = 403;
const THREAD_DELETED = 407;
const THREAD_UPDATED = 408;
export const UPDATE_PRESENCE = 100;
export const USER_JOINED = 101;
export const ROOM_STATE = 104;
export const YDOC = 300;
const OWN_ACTOR = 1;
const EMPTY_YDOC = { update: 'AAA=', stateVector: 'AA==' };
const VISITOR_ID = 'anon_visitor';
export const SCOPES = ['room:write', 'comments:write'];

function createToken(uid: string, room: string) {
  const payload = { k: 'acc', uid, perms: { [room]: SCOPES }, iat: 0, exp: 4_000_000_000 };
  return `h.${Buffer.from(JSON.stringify(payload)).toString('base64')}.s`;
}

type Body = { content: { children: { text: string }[] }[] };
type Comment = { id: string; threadId: string; userId: string; metadata: Record<string, unknown>; body?: Body; [key: string]: unknown };
type Thread = { id: string; resolved: boolean; metadata: Record<string, unknown>; comments: Comment[]; [key: string]: unknown };

export const texts = ({ comments }: Thread) =>
  comments.map(({ body }) => body?.content.map(({ children }) => children.map(({ text }) => text).join('')).join('\n'));

export async function openRoom(page: Page) {
  await page.goto(`/?room=${FAKE_ROOM}`);
  const status = page.getByTestId('collaboration-status-text').or(page.getByLabel(/Just you|online/));
  await expect(status.filter({ visible: true })).toBeVisible();
  await expect(page.locator('[data-board="true"]')).toBeVisible();
}

export async function fakeLiveblocks(page: Page | BrowserContext) {
  const threads: Thread[] = [];
  const room = { threads, isRefusing: false, isLosingAnswers: false, isNextPageFailing: false, addThread, removeThread, setOffline, addPeer, changePeer };
  const sockets = new Set<WebSocketRoute>();
  const usedIds = new Set<string>();
  let isOffline = false;

  const send = (message: object) => {
    for (const socket of sockets) socket.send(JSON.stringify(message));
  };
  const announce = (type: number, threadId: string) => send({ type, threadId });

  function setOffline(offline: boolean) {
    isOffline = offline;
    if (!offline) return;
    for (const socket of sockets) void socket.close();
    sockets.clear();
  }

  function addPeer(actor: number, presence: object) {
    send({ type: USER_JOINED, actor, id: `anon_${actor}`, info: {}, scopes: SCOPES });
    send({ type: UPDATE_PRESENCE, actor, data: presence, targetActor: OWN_ACTOR });
  }

  function changePeer(actor: number, presence: object) {
    send({ type: UPDATE_PRESENCE, actor, data: presence });
  }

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
    const { room } = route.request().postDataJSON();
    return route.fulfill({ json: { token: createToken(VISITOR_ID, room) } });
  });
  function removeThread(id: string) {
    threads.splice(threads.findIndex((thread) => thread.id === id), 1);
    announce(THREAD_DELETED, id);
  }

  await page.routeWebSocket(/liveblocks\.io/, (ws) => {
    if (isOffline) return void ws.close();
    sockets.add(ws);
    ws.onClose(() => void sockets.delete(ws));
    ws.send(JSON.stringify({ type: ROOM_STATE, actor: OWN_ACTOR, nonce: 'n', scopes: SCOPES, users: {}, meta: {} }));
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

    if (isOffline) return route.abort('internetdisconnected');

    const url = new URL(request.url());
    const [, threadId, action, commentId] = /\/thread(?:s|-with-notification)\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(url.pathname) ?? [];
    const thread = threads.find(({ id }) => id === threadId);
    if (request.method() === 'GET') {
      if (thread) return reply({ thread });
      const meta = { requestedAt: new Date().toISOString(), permissionHints: {} };
      const listing = { data: threads, inboxNotifications: [], subscriptions: [], meta };
      if (threadId === 'delta') {
        return reply({ ...listing, deletedThreads: [], deletedInboxNotifications: [], deletedSubscriptions: [] });
      }

      const start = Number(url.searchParams.get('cursor'));
      if (start > 0 && room.isNextPageFailing) {
        room.isNextPageFailing = false;
        return reply({ message: 'Failed' }, 500);
      }
      const end = start + PAGE_SIZE;
      const nextCursor = end < threads.length ? String(end) : null;
      return reply({ ...listing, data: threads.slice(start, end), meta: { ...meta, nextCursor } });
    }
    if (room.isRefusing) return reply({ message: 'Refused' }, 403);

    const body = request.postDataJSON();
    const now = new Date().toISOString();
    const [, roomId] = /\/rooms\/([^/]+)/.exec(url.pathname) ?? [];
    const stamps = { roomId, createdAt: now, updatedAt: now };
    const toComment = (input: object, id: string) =>
      ({ type: 'comment', threadId: id, userId: VISITOR_ID, ...stamps, reactions: [], attachments: [], metadata: {}, ...input }) as unknown as Comment;

    const confirm = (json: unknown, id: string) => {
      if (room.isLosingAnswers) return route.abort('connectionreset');
      announce(COMMENT_CREATED, id);
      return reply(json);
    };
    const isTaken = (id: string) => usedIds.has(id) || !usedIds.add(id);

    if (!threadId) {
      if (isTaken(body.id)) return reply({ message: 'Conflict' }, 409);
      const created: Thread = { type: 'thread', id: body.id, ...stamps, resolved: false, metadata: body.metadata, comments: [toComment(body.comment, body.id)] };
      usedIds.add(body.comment.id);
      threads.push(created);
      return confirm(created, created.id);
    }
    if (!thread) return reply({}, 404);
    if (action?.startsWith('mark-as')) {
      thread.resolved = action === 'mark-as-resolved';
      announce(THREAD_UPDATED, threadId);
      return reply({});
    }
    if (action === 'metadata') {
      Object.assign(thread.metadata, body);
      announce(THREAD_METADATA_UPDATED, threadId);
      return reply(thread.metadata);
    }
    if (request.method() === 'DELETE') {
      thread.comments = thread.comments.filter(({ id }) => id !== commentId);
      if (thread.comments.length === 0) threads.splice(threads.indexOf(thread), 1);
      return reply({});
    }
    const existing = thread.comments.find(({ id }) => id === commentId);
    if (existing) {
      Object.assign(existing, { body: body.body, editedAt: now });
      announce(COMMENT_EDITED, threadId);
      return reply(existing);
    }
    if (isTaken(body.id)) return reply({ message: 'Conflict' }, 409);
    const comment = toComment(body, threadId);
    thread.comments.push(comment);
    return confirm(comment, threadId);
  });

  return room;
}
