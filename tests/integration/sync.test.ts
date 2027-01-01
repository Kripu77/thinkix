import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { Person } from '@/app/api/allowance';
import { user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';
import { boards } from '@/app/api/db/sync-schema';
import { DELETE, GET, POST } from '@/app/api/sync/boards/[id]/route';
import { GET as GET_COLLECTIONS, POST as POST_COLLECTIONS } from '@/app/api/sync/collections/route';
import { GET as LIST } from '@/app/api/sync/route';
import { CollectionsDoc } from '@thinkix/collections';

const { session } = vi.hoisted(() => ({ session: { person: {} as Person } }));
vi.mock('@/app/api/auth/auth', () => ({ isSignInReady: () => true, readPerson: async () => session.person }));

const DOC_ID = randomUUID();
const BIG = 2_500_000;

type Pro = Extract<Person, { plan: 'pro' }>;

async function join(): Promise<Pro> {
  const userId = randomUUID();
  await connectDatabase().insert(user).values({ id: userId, name: 'Sam', email: `${userId}@example.com` });
  return { plan: 'pro', id: `stripe:${userId}`, userId, since: new Date(), name: 'Sam' };
}

function draw(shapes: Record<string, string>, from?: Y.Doc): Y.Doc {
  const ydoc = new Y.Doc();
  if (from) Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(from));
  ydoc.getMap('meta').set('name', 'Trip');
  for (const [id, text] of Object.entries(shapes)) ydoc.getMap('elements').set(id, text);
  return ydoc;
}

function encode({ docId = DOC_ID, update, vector = new Uint8Array([0]) }: { docId?: string; update: Uint8Array; vector?: Uint8Array }) {
  const encoder = encoding.createEncoder();
  encoding.writeVarString(encoder, docId);
  encoding.writeVarUint8Array(encoder, update);
  encoding.writeVarUint8Array(encoder, vector);
  return encoding.toUint8Array(encoder);
}

// Each item names a different right neighbour, so Yjs compares every pair.
function craftSlowUpdate(items: number): Uint8Array {
  const encoder = encoding.createEncoder();
  const write = (...values: number[]) => values.forEach((value) => encoding.writeVarUint(encoder, value));
  const first = items + 1;
  write(first, 1, first, 0, 4, 1);
  encoding.writeVarString(encoder, 'a');
  encoding.writeVarString(encoder, 'x'.repeat(first));
  const newestFirst = Array.from({ length: items }, (_, index) => items - index);
  for (const item of newestFirst) write(1, item, 0, 65, first, item, 1);
  write(0);
  return encoding.toUint8Array(encoder);
}

const getBoardId = vi.fn<() => string>();

function call(handler: typeof GET, { body, as, from }: { body?: Uint8Array; as?: string; from?: string } = {}) {
  const account = as ?? (session.person as Pro).userId;
  const request = new Request('http://localhost/api/sync', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-thinkix-account': account },
    body: body as BodyInit,
  });
  request.headers.set('host', 'localhost');
  if (from) request.headers.set('origin', from);
  return handler(request, { params: Promise.resolve({ id: getBoardId() }) });
}

const send = (ydoc: Y.Doc, docId?: string) => call(POST, { body: encode({ docId, update: Y.encodeStateAsUpdate(ydoc) }) });

async function sync(ydoc: Y.Doc): Promise<void> {
  const body = encode({ update: Y.encodeStateAsUpdate(ydoc), vector: Y.encodeStateVector(ydoc) });
  const decoder = decoding.createDecoder(new Uint8Array(await (await call(POST, { body })).arrayBuffer()));
  decoding.readVarString(decoder);
  decoding.readVarUint8Array(decoder);
  Y.applyUpdate(ydoc, decoding.readVarUint8Array(decoder));
}

async function readShapes(): Promise<unknown> {
  const decoder = decoding.createDecoder(new Uint8Array(await (await call(GET)).arrayBuffer()));
  decoding.readVarString(decoder);
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, decoding.readVarUint8Array(decoder));
  return ydoc.getMap('elements').toJSON();
}

const list = async () => (await (await call(LIST)).json()).boards;

async function syncCollections(doc: CollectionsDoc): Promise<void> {
  const answer = await call(POST_COLLECTIONS, { body: doc.encode() });
  const decoder = decoding.createDecoder(new Uint8Array(await answer.arrayBuffer()));
  decoding.readVarString(decoder);
  doc.receive(decoding.readVarUint8Array(decoder));
}

describe.skipIf(!process.env.TEST_DATABASE_URL)('board sync', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('KV_REST_API_URL', '');
  });
  beforeEach(async () => {
    getBoardId.mockReturnValue(randomUUID());
    session.person = await join();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('gives two devices that worked offline the same board', async () => {
    const laptop = draw({ note: 'old', gone: 'x' });
    await sync(laptop);
    const phone = draw({ pin: 'phone' }, laptop);
    laptop.getMap('elements').set('note', 'laptop');
    laptop.getMap('elements').delete('gone');

    await sync(phone);
    await sync(laptop);
    await sync(phone);

    expect(laptop.getMap('elements').toJSON()).toEqual({ note: 'laptop', pin: 'phone' });
    expect(phone.getMap('elements').toJSON()).toEqual({ note: 'laptop', pin: 'phone' });
    expect(await list()).toEqual([expect.objectContaining({ id: getBoardId(), name: 'Trip', isDeleted: false })]);
  });

  it('keeps collections from two devices, for their owner only', async () => {
    const [laptop, phone] = [new CollectionsDoc(), new CollectionsDoc()];
    laptop.addCollection({ name: 'Travel' });
    phone.addTag({ name: 'client' });
    await Promise.all([syncCollections(laptop), syncCollections(phone)]);
    await syncCollections(laptop);
    expect(laptop.read()).toMatchObject({ collections: [{ name: 'Travel' }], tags: [{ name: 'client' }] });
    const version = async () => (await (await call(LIST)).json()).collectionsVersion;
    const before = await version();
    await syncCollections(laptop);
    expect(await version()).toBe(before);

    const broken = await call(POST_COLLECTIONS, { body: new Uint8Array([1, 2, 3]) });
    const huge = await call(POST_COLLECTIONS, { body: new Uint8Array(1_000_001) });
    expect([broken.status, huge.status]).toEqual([400, 413]);

    const owner = session.person as Pro;
    session.person = { plan: 'free', id: owner.userId, userId: owner.userId, since: new Date() };
    expect((await call(POST_COLLECTIONS, { body: phone.encode() })).status).toBe(403);
    expect((await call(GET_COLLECTIONS)).status).toBe(200);
    session.person = await join();
    expect((await call(GET_COLLECTIONS)).status).toBe(404);
    expect(await version()).toBeUndefined();
  });

  it('keeps both of two saves that arrive together', async () => {
    const start = draw({ note: 'a' });
    await send(start);
    await Promise.all([send(draw({ left: '1' }, start)), send(draw({ right: '2' }, start))]);
    expect(await readShapes()).toEqual({ note: 'a', left: '1', right: '2' });
  });

  it('changes nothing when the same save arrives twice', async () => {
    const board = draw({ note: 'a' });
    await send(board);
    const [before] = await list();
    await send(board);
    expect(await list()).toEqual([before]);
  });

  it('never shows or changes another person’s board', async () => {
    await send(draw({ note: 'mine' }));
    const owner = session.person;
    session.person = await join();

    expect((await call(GET)).status).toBe(404);
    expect(await list()).toEqual([]);
    expect((await send(draw({ note: 'theirs' }))).status).toBe(200);
    expect((await call(DELETE)).status).toBe(204);

    session.person = owner;
    expect(await readShapes()).toEqual({ note: 'mine' });
  });

  it('answers only the account the browser thinks it is using', async () => {
    expect((await call(GET, { as: randomUUID() })).status).toBe(401);
    session.person = { plan: 'guest', id: 'visitor' };
    expect((await call(GET, { as: 'visitor' })).status).toBe(401);
  });

  it('refuses a request sent from another site', async () => {
    await send(draw({ note: 'a' }));
    for (const from of ['https://evil.example', 'http://localhost.evil.example', 'null']) {
      expect((await call(DELETE, { from })).status).toBe(403);
    }
    expect((await call(DELETE, { from: 'http://localhost' })).status).toBe(204);
  });

  it('still opens and deletes boards after Pro ends, but saves nothing', async () => {
    await send(draw({ note: 'a' }));
    const { userId } = session.person as Pro;
    session.person = { plan: 'free', id: userId, userId, since: new Date() };

    expect((await send(draw({ note: 'b' }))).status).toBe(403);
    expect(await readShapes()).toEqual({ note: 'a' });
    expect((await call(DELETE)).status).toBe(204);
  });

  it('erases a deleted board and never brings it back', async () => {
    const board = draw({ note: 'a' });
    await send(board);
    await call(DELETE);

    expect((await send(board)).status).toBe(410);
    expect((await call(GET)).status).toBe(410);
    expect(await list()).toEqual([expect.objectContaining({ name: '', isDeleted: true })]);
    const [row] = await connectDatabase().select().from(boards).where(eq(boards.id, getBoardId()));
    expect(row.doc).toBeNull();
  });

  it('leaves nothing behind when a first upload is refused', async () => {
    const board = draw({ note: 'a' });
    const seen = Y.encodeStateVector(board);
    board.getMap('elements').set('late', 'b');
    const refused = [
      [encode({ update: new Uint8Array([9, 9, 9]) }), 400],
      [new Uint8Array([255]), 400],
      [encode({ docId: 'not-an-id', update: Y.encodeStateAsUpdate(board) }), 400],
      [encode({ update: Y.encodeStateAsUpdate(board, seen) }), 409],
      [new Uint8Array(4_000_001), 413],
    ] as const;
    for (const [body, status] of refused) expect((await call(POST, { body })).status).toBe(status);
    expect(await list()).toEqual([]);
  });

  it('refuses a board that grows past 4 MB and keeps the last good one', async () => {
    const board = draw({ photo: 'a'.repeat(BIG) });
    await send(board);
    expect((await send(draw({ second: 'b'.repeat(BIG) }))).status).toBe(413);
    expect(await readShapes()).toEqual({ photo: 'a'.repeat(BIG) });
  });

  it('counts deleted boards towards the limit, but still saves the ones already there', async () => {
    const ownerId = (session.person as Pro).userId;
    const rows = Array.from({ length: 4999 }, () => ({
      ownerId, id: randomUUID(), docId: DOC_ID, name: '', version: randomUUID(), updatedAt: new Date(), deletedAt: new Date(),
    }));
    await connectDatabase().insert(boards).values(rows);
    const last = draw({ note: 'a' });
    expect((await send(last)).status).toBe(200);
    expect((await send(draw({ note: 'b' }, last))).status).toBe(200);
    getBoardId.mockReturnValue(randomUUID());
    expect(await (await send(last)).json()).toEqual({ reason: 'full' });
    expect((await call(DELETE)).status).toBe(413);
  });

  it('never merges two documents that share a board id', async () => {
    await send(draw({ note: 'a' }));
    const answer = await send(draw({ note: 'b' }), randomUUID());
    expect(await answer.json()).toEqual({ reason: 'other-document' });
    expect(await readShapes()).toEqual({ note: 'a' });
  });

  it('answers busy, and leaves the rest of the site alone, while saves are stuck', async () => {
    const board = draw({ note: 'a' });
    const { userId } = session.person as Pro;
    await connectDatabase().transaction(async (transaction) => {
      await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
      const saves = Promise.all(Array.from({ length: 6 }, () => send(board)));
      await new Promise((resolve) => setTimeout(resolve, 200));
      const startedAt = Date.now();
      await connectDatabase().execute(sql`select 1`);
      expect(Date.now() - startedAt).toBeLessThan(500);
      expect((await saves).map(({ status }) => status)).toEqual(Array(6).fill(503));
    });
    expect((await send(board)).status).toBe(200);
  }, 15_000);

  it('stops a crafted upload that would keep the server busy', async () => {
    const startedAt = Date.now();
    const answer = await call(POST, { body: encode({ update: craftSlowUpdate(20_000) }) });
    expect(answer.status).toBe(400);
    expect(Date.now() - startedAt).toBeLessThan(3000);
    expect(await list()).toEqual([]);
  });

  it('keeps a board deleted when its first upload is still on its way', async () => {
    const [upload, deletion] = [send(draw({ note: 'a' })), call(DELETE)];
    await Promise.all([upload, deletion]);
    expect((await call(GET)).status).toBe(410);
    expect((await send(draw({ note: 'a' }))).status).toBe(410);
  });

  it('still saves while the rate limit cannot be read', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'http://127.0.0.1:1');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'only-for-tests');
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    expect((await send(draw({ note: 'a' }))).status).toBe(200);
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  });

  it('removes every board with its account', async () => {
    await send(draw({ note: 'a' }));
    const { userId } = session.person as Pro;
    await connectDatabase().delete(user).where(eq(user.id, userId));
    expect(await connectDatabase().select().from(boards).where(eq(boards.ownerId, userId))).toEqual([]);
  });
});
