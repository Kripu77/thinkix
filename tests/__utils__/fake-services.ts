import * as Y from 'yjs';

export class FakeRedis {
  isDown = false;
  private values = new Map<string, unknown>();

  private check() {
    if (this.isDown) throw new Error('Command failed: ["set","secret-value"]');
  }

  addTelemetry() {}

  async set(key: string, value: unknown, { nx }: { nx?: boolean } = {}) {
    this.check();
    if (nx && this.values.has(key)) return null;
    this.values.set(key, structuredClone(value));
    return 'OK';
  }

  async get(key: string) {
    this.check();
    return this.values.get(key) ?? null;
  }

  async del(key: string) {
    return this.values.delete(key) ? 1 : 0;
  }

  async getdel(key: string) {
    const value = await this.get(key);
    await this.del(key);
    return value;
  }

  async eval(_script: string, [key]: string[], [holder]: unknown[]) {
    return this.values.get(key) === holder ? this.del(key) : 0;
  }
}

export class FakeLiveblocks {
  isRefusingSaves = false;
  rooms = new Map<string, Y.Doc>();
  events: Record<string, unknown>[] = [];
  presence: Record<string, unknown>[] = [];
  threads = new Map<string, Record<string, unknown> & { comments: Record<string, unknown>[] }>();
  isOutOfComments = false;

  answer = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname === '/v2/rooms') {
      const { id } = await request.json();
      this.rooms.set(id, new Y.Doc());
      return Response.json({ type: 'room', id, metadata: {}, defaultAccesses: [], groupsAccesses: {}, usersAccesses: {} });
    }
    const [, roomId, path] = /\/v2\/rooms\/([^/]+)\/?(.*)$/.exec(new URL(request.url).pathname) ?? [];
    const room = this.rooms.get(roomId);
    if (!room) return Response.json({ message: `Room ${roomId} not found` }, { status: 404 });
    if (!path) return Response.json({ type: 'room', id: roomId, createdAt: '2026-12-01T10:00:00Z', lastConnectionAt: '2026-12-02T10:00:00Z' });
    if (path === 'threads') return Response.json({ data: [...this.threads.values()].filter((thread) => thread.roomId === roomId) });
    const [, threadId, action] = /^threads\/([^/]+)\/?(.*)$/.exec(path) ?? [];
    if (threadId) return this.answerThread(threadId, action, request);
    if (path === 'ydoc-binary') return new Response(Y.encodeStateAsUpdate(room) as BodyInit);
    if (path === 'ydoc' && this.isRefusingSaves) return Response.json({ message: 'Too many requests' }, { status: 429 });
    if (path === 'ydoc') Y.applyUpdate(room, new Uint8Array(await request.arrayBuffer()));
    if (path === 'presence') this.presence.push(await request.json());
    if (path === 'broadcast_event') this.events.push(await request.json());
    return new Response(null, { status: 200 });
  };

  private async answerThread(id: string, action: string, request: Request): Promise<Response> {
    const thread = this.threads.get(id);
    if (!thread) return Response.json({ message: `Thread ${id} not found` }, { status: 404 });
    if (action === 'comments' && this.isOutOfComments) return Response.json({ message: `Limit reached in ${request.url}` }, { status: 403 });
    if (action === 'comments') {
      thread.comments.push({ type: 'comment', id: `cm_${thread.comments.length}`, reactions: [], createdAt: new Date().toISOString(), ...(await request.json()) });
      return Response.json(thread.comments.at(-1));
    }
    if (action) thread.resolved = action === 'mark-as-resolved';
    return Response.json(thread);
  }
}
