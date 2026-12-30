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

  async eval(_script: string, [key]: string[], [holder]: unknown[]) {
    return this.values.get(key) === holder ? this.del(key) : 0;
  }
}

export class FakeLiveblocks {
  isRefusingSaves = false;
  rooms = new Map<string, Y.Doc>();
  events: Record<string, unknown>[] = [];
  presence: Record<string, unknown>[] = [];

  answer = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname === '/v2/rooms') {
      const { id } = await request.json();
      this.rooms.set(id, new Y.Doc());
      return Response.json({ type: 'room', id, metadata: {}, defaultAccesses: [], groupsAccesses: {}, usersAccesses: {} });
    }
    const [, roomId, path] = /\/v2\/rooms\/([^/]+)\/(.+)$/.exec(new URL(request.url).pathname) ?? [];
    const room = this.rooms.get(roomId);
    if (!room) return Response.json({ message: `Room ${roomId} not found` }, { status: 404 });
    if (path === 'ydoc-binary') return new Response(Y.encodeStateAsUpdate(room) as BodyInit);
    if (path === 'ydoc' && this.isRefusingSaves) return Response.json({ message: 'Too many requests' }, { status: 429 });
    if (path === 'ydoc') Y.applyUpdate(room, new Uint8Array(await request.arrayBuffer()));
    if (path === 'presence') this.presence.push(await request.json());
    if (path === 'broadcast_event') this.events.push(await request.json());
    return new Response(null, { status: 200 });
  };
}
