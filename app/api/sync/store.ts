import { randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { and, count, eq, sql } from 'drizzle-orm';
import * as Y from 'yjs';
import type { Person, SignedIn } from '../allowance';
import { connectSyncDatabase } from '../db/client';
import { boards } from '../db/sync-schema';
import { Refusal } from '../refusal';

export const MAX_BOARD_BYTES = 4_000_000;
const MAX_BOARDS_AND_MARKERS = 5000;
const MAX_OWNER_BYTES = 1_000_000_000;
const MAX_NAME_LENGTH = 200;
const MERGE_TIMEOUT_MS = 1000;
const LOCK_TIMEOUT_CODE = '55P03';

export type Pro = Extract<Person, { plan: 'pro' }>;

export interface BoardChange {
  docId: string;
  update: Uint8Array;
  vector: Uint8Array;
}

type Board = typeof boards.$inferSelect;
type Transaction = Parameters<Parameters<ReturnType<typeof connectSyncDatabase>['transaction']>[0]>[0];

const isBoard = ({ userId }: SignedIn, id: string) => and(eq(boards.ownerId, userId), eq(boards.id, id));

function mergeNow(stored: Uint8Array | null | undefined, { update, vector }: BoardChange) {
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
  } finally {
    ydoc.destroy();
  }
}

// A small crafted update can keep Yjs busy for minutes. Only vm can stop it.
function merge(stored: Uint8Array | null | undefined, change: BoardChange): ReturnType<typeof mergeNow> {
  try {
    return runInNewContext('merge()', { merge: () => mergeNow(stored, change) }, { timeout: MERGE_TIMEOUT_MS });
  } catch (error) {
    throw error instanceof Refusal ? error : new Refusal('invalid');
  }
}

async function checkRoom(transaction: Transaction, { userId }: SignedIn, board?: Board, doc?: Uint8Array): Promise<void> {
  const [used] = await transaction
    .select({ rows: count(), bytes: sql`coalesce(sum(octet_length(${boards.doc})), 0)`.mapWith(Number) })
    .from(boards)
    .where(eq(boards.ownerId, userId));
  const growth = (doc?.byteLength ?? 0) - (board?.doc?.byteLength ?? 0);
  const isTooMany = !board && used.rows >= MAX_BOARDS_AND_MARKERS;
  if (isTooMany || (growth > 0 && used.bytes + growth > MAX_OWNER_BYTES)) throw new Refusal('full');
}

const isBusy = (error: unknown) => {
  const { cause, message } = error as { cause?: { code?: string }; message?: string };
  return cause?.code === LOCK_TIMEOUT_CODE || message?.includes('timeout exceeded when trying to connect');
};

const lockOwner = (transaction: Transaction, { userId }: SignedIn) =>
  transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);

type Change<Result> = (transaction: Transaction, board?: Board) => Promise<Result>;

async function changeBoard<Result>(person: SignedIn, id: string, change: Change<Result>): Promise<Result> {
  try {
    return await connectSyncDatabase().transaction(async (transaction) => {
      await transaction.execute(sql`set local lock_timeout = '2s'`);
      await lockOwner(transaction, person);
      const [board] = await transaction.select().from(boards).where(isBoard(person, id));
      return change(transaction, board);
    });
  } catch (error) {
    throw isBusy(error) ? new Refusal('busy') : error;
  }
}

export const exchangeBoard = (person: Pro, id: string, change: BoardChange) =>
  changeBoard(person, id, async (transaction, board) => {
    if (board?.deletedAt) throw new Refusal('deleted');
    if (board && board.docId !== change.docId) throw new Refusal('other-document');

    const { doc, name, missing, vector } = merge(board?.doc, change);
    if (board?.doc && Buffer.compare(board.doc, doc) === 0) return { version: board.version, missing, vector };
    if (doc.byteLength > MAX_BOARD_BYTES) throw new Refusal('too-big');
    await checkRoom(transaction, person, board, doc);

    const saved = { doc, name, version: randomUUID(), updatedAt: new Date() };
    await transaction
      .insert(boards)
      .values({ ownerId: person.userId, id, docId: change.docId, ...saved })
      .onConflictDoUpdate({ target: [boards.ownerId, boards.id], set: saved });
    return { version: saved.version, missing, vector };
  });

// Marks even an unknown board, whose first upload may still be on its way.
export const deleteBoard = (person: SignedIn, id: string) =>
  changeBoard(person, id, async (transaction, board) => {
    if (board?.deletedAt) return;
    await checkRoom(transaction, person, board);
    const now = new Date();
    const marker = { doc: null, name: '', version: randomUUID(), updatedAt: now, deletedAt: now };
    await transaction
      .insert(boards)
      .values({ ownerId: person.userId, id, docId: randomUUID(), ...marker })
      .onConflictDoUpdate({ target: [boards.ownerId, boards.id], set: marker });
  });

export const listBoards = ({ userId }: SignedIn, database = connectSyncDatabase()) =>
  database
    .select({
      id: boards.id,
      docId: boards.docId,
      name: boards.name,
      version: boards.version,
      updatedAt: boards.updatedAt,
      isDeleted: sql<boolean>`${boards.deletedAt} is not null`,
    })
    .from(boards)
    .where(eq(boards.ownerId, userId));

export async function readBoard(person: SignedIn, id: string) {
  const [board] = await connectSyncDatabase().select().from(boards).where(isBoard(person, id));
  if (!board) throw new Refusal('not-found');
  if (!board.doc) throw new Refusal('deleted');
  return { docId: board.docId, doc: board.doc };
}
