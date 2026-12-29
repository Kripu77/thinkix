import { randomUUID } from 'node:crypto';
import { and, count, eq, isNull, sql } from 'drizzle-orm';
import * as Y from 'yjs';
import type { Person } from '../allowance';
import { connectDatabase } from '../db/client';
import { boards } from '../db/sync-schema';
import { Refusal } from './refusal';

export const MAX_BOARD_BYTES = 4_000_000;
export const MAX_BOARDS = 2000;
export const MAX_OWNER_BYTES = 1_000_000_000;
const MAX_NAME_LENGTH = 200;
const LOCK_TIMEOUT_CODE = '55P03';

export type SignedIn = Exclude<Person, { plan: 'guest' }>;
export type Pro = Extract<Person, { plan: 'pro' }>;

export interface BoardChange {
  docId: string;
  update: Uint8Array;
  vector: Uint8Array;
}

type Transaction = Parameters<Parameters<ReturnType<typeof connectDatabase>['transaction']>[0]>[0];

const isBoard = ({ userId }: SignedIn, id: string) => and(eq(boards.ownerId, userId), eq(boards.id, id));

function merge(stored: Uint8Array | null, { update, vector }: BoardChange) {
  const ydoc = new Y.Doc();
  try {
    if (stored) Y.applyUpdate(ydoc, stored);
    Y.applyUpdate(ydoc, update);
    if (ydoc.store.pendingStructs || ydoc.store.pendingDs) throw new Refusal('resend');
    const name = ydoc.getMap('meta').get('name');
    return {
      doc: Y.encodeStateAsUpdate(ydoc),
      // Postgres text refuses a zero character.
      name: typeof name === 'string' ? name.replaceAll('\0', '').slice(0, MAX_NAME_LENGTH) : '',
      missing: Y.encodeStateAsUpdate(ydoc, vector),
      vector: Y.encodeStateVector(ydoc),
    };
  } catch (error) {
    throw error instanceof Refusal ? error : new Refusal('invalid');
  } finally {
    ydoc.destroy();
  }
}

async function checkRoom(transaction: Transaction, { userId }: Pro): Promise<void> {
  const [used] = await transaction
    .select({ boards: count(), bytes: sql`coalesce(sum(octet_length(${boards.doc})), 0)`.mapWith(Number) })
    .from(boards)
    .where(and(eq(boards.ownerId, userId), isNull(boards.deletedAt)));
  if (used.boards > MAX_BOARDS || used.bytes > MAX_OWNER_BYTES) throw new Refusal('full');
}

async function mergeBoard(transaction: Transaction, person: Pro, id: string, change: BoardChange) {
  // A queue of saves would hold every connection sign-in needs.
  await transaction.execute(sql`set local lock_timeout = '2s'`);
  const start = { ownerId: person.userId, id, docId: change.docId, name: '', version: randomUUID(), updatedAt: new Date() };
  await transaction.insert(boards).values(start).onConflictDoNothing();
  const [board] = await transaction.select().from(boards).where(isBoard(person, id)).for('update');
  if (board.deletedAt) throw new Refusal('deleted');
  if (board.docId !== change.docId) throw new Refusal('other-document');

  const { doc, name, missing, vector } = merge(board.doc, change);
  if (board.doc && Buffer.compare(board.doc, doc) === 0) return { version: board.version, missing, vector };
  if (doc.byteLength > MAX_BOARD_BYTES) throw new Refusal('too-big');

  const version = randomUUID();
  await transaction.update(boards).set({ doc, name, version, updatedAt: new Date() }).where(isBoard(person, id));
  await checkRoom(transaction, person);
  return { version, missing, vector };
}

export async function exchangeBoard(person: Pro, id: string, change: BoardChange) {
  try {
    return await connectDatabase().transaction((transaction) => mergeBoard(transaction, person, id, change));
  } catch (error) {
    const { cause } = error as { cause?: { code?: string } };
    throw cause?.code === LOCK_TIMEOUT_CODE ? new Refusal('busy') : error;
  }
}

export const listBoards = ({ userId }: SignedIn) =>
  connectDatabase()
    .select({
      id: boards.id,
      name: boards.name,
      version: boards.version,
      updatedAt: boards.updatedAt,
      isDeleted: sql<boolean>`${boards.deletedAt} is not null`,
    })
    .from(boards)
    .where(eq(boards.ownerId, userId));

export async function readBoard(person: SignedIn, id: string) {
  const [board] = await connectDatabase().select().from(boards).where(isBoard(person, id));
  if (!board) throw new Refusal('not-found');
  if (!board.doc) throw new Refusal('deleted');
  return { docId: board.docId, version: board.version, doc: board.doc };
}

export async function deleteBoard(person: SignedIn, id: string): Promise<void> {
  const now = new Date();
  const deleted = await connectDatabase()
    .update(boards)
    .set({ doc: null, name: '', version: randomUUID(), updatedAt: now, deletedAt: now })
    .where(isBoard(person, id))
    .returning({ id: boards.id });
  if (deleted.length === 0) throw new Refusal('not-found');
}
