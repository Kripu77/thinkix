import { randomUUID } from 'node:crypto';
import type { OAuthTokens } from '@ai-sdk/mcp';
import { and, asc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
import { UNUSED_DAYS, type Access, type ConnectorId } from '../../../features/connectors/catalog';
import { connectConnectorDatabase, connectDatabase } from '../db/client';
import { connections } from '../db/connector-schema';
import { Refusal } from '../refusal';
import { APPS } from './apps';
import { refreshLogin } from './login';
import { open, seal } from './seal';

const DAY_MS = 86_400_000;
const MIN_KEY_LIFE_MS = 60_000;
const MAX_ENDED_PER_RUN = 200;

type Row = typeof connections.$inferSelect;
type Transaction = Parameters<Parameters<ReturnType<typeof connectConnectorDatabase>['transaction']>[0]>[0];

const NO_KEY = { sealed: null, keyVersion: null, expiresAt: null, alwaysAllowed: [] };

const readCutoff = () => new Date(Date.now() - UNUSED_DAYS * DAY_MS);
const isUnused = ({ lastUsedAt }: Row) => lastUsedAt < readCutoff();
const isWorking = (row: Row) => row.state === 'working' && !isUnused(row);
const isExpiring = ({ expiresAt }: Row) => expiresAt !== null && expiresAt.getTime() < Date.now() + MIN_KEY_LIFE_MS;

const isConnection = (userId: string, connector: ConnectorId) =>
  and(eq(connections.userId, userId), eq(connections.connector, connector));

const sealTokens = (tokens: OAuthTokens, id: string) => ({
  ...seal(JSON.stringify(tokens), id),
  expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
});

function openTokens({ id, sealed, keyVersion }: Row): OAuthTokens {
  if (!sealed || !keyVersion) throw new Refusal('needs-login');
  return JSON.parse(open({ sealed, keyVersion }, id));
}

const describeRow = (row: Row) => ({
  connector: row.connector,
  access: row.access,
  accountName: row.accountName ?? undefined,
  state: row.state === 'working' && isUnused(row) ? 'unused' : row.state,
  alwaysAllowed: row.alwaysAllowed,
  endsAt: new Date(row.lastUsedAt.getTime() + UNUSED_DAYS * DAY_MS),
});

export async function listConnections(userId: string) {
  const rows = await connectDatabase().select().from(connections).where(eq(connections.userId, userId));
  return rows.map(describeRow);
}

async function changeWorking(userId: string, connector: ConnectorId, change: object, needs?: SQL) {
  const isUsable = and(eq(connections.state, 'working'), gte(connections.lastUsedAt, readCutoff()), needs);
  const [row] = await connectDatabase()
    .update(connections)
    .set(change)
    .where(and(isConnection(userId, connector), isUsable))
    .returning();
  if (!row) throw new Refusal('needs-login');
  return describeRow(row);
}

export const changeAccess = (userId: string, connector: ConnectorId, access: Access) =>
  changeWorking(userId, connector, access === 'read' ? { access, alwaysAllowed: [] } : { access });

export function allowAlways(userId: string, connector: ConnectorId, tool: string, isAllowed: boolean) {
  const others = sql`array_remove(${connections.alwaysAllowed}, ${tool}::text)`;
  if (!isAllowed) return changeWorking(userId, connector, { alwaysAllowed: others });
  const alwaysAllowed = sql`array_append(${others}, ${tool}::text)`;
  return changeWorking(userId, connector, { alwaysAllowed }, eq(connections.access, 'write'));
}

export async function saveConnection(
  { userId, connector, access }: { userId: string; connector: ConnectorId; access: Access },
  tokens: OAuthTokens,
  accountName?: string,
): Promise<void> {
  const now = new Date();
  const fresh = { access, accountName, alwaysAllowed: [], state: 'working' as const, lastUsedAt: now, connectedAt: now };
  await connectDatabase().transaction(async (transaction) => {
    const [{ id }] = await transaction
      .insert(connections)
      .values({ id: randomUUID(), userId, connector, ...fresh })
      .onConflictDoUpdate({ target: [connections.userId, connections.connector], set: fresh })
      .returning({ id: connections.id });
    await transaction.update(connections).set(sealTokens(tokens, id)).where(eq(connections.id, id));
  });
}

async function refreshLocked(transaction: Transaction, id: string): Promise<string | undefined> {
  const [row] = await transaction.select().from(connections).where(eq(connections.id, id)).for('update');
  if (!row || !isWorking(row)) return undefined;
  if (!isExpiring(row)) return openTokens(row).access_token;
  const answer = await refreshLogin(APPS[row.connector], openTokens(row));
  if (answer.state === 'down') throw new Refusal('app-down');
  const change = answer.state === 'working' ? sealTokens(answer.tokens, id) : { ...NO_KEY, state: 'ended' as const };
  await transaction.update(connections).set(change).where(eq(connections.id, id));
  return answer.state === 'working' ? answer.tokens.access_token : undefined;
}

export interface Login extends Pick<Row, 'access' | 'alwaysAllowed'> {
  key: string;
}

export async function readLogin(userId: string, connector: ConnectorId): Promise<Login> {
  const [row] = await connectDatabase().select().from(connections).where(isConnection(userId, connector));
  if (!row) throw new Refusal('not-found');
  if (!isWorking(row)) throw new Refusal('needs-login');
  const { access, alwaysAllowed } = row;
  if (!isExpiring(row)) return { key: openTokens(row).access_token, access, alwaysAllowed };
  const key = await connectConnectorDatabase().transaction((transaction) => refreshLocked(transaction, row.id));
  if (!key) throw new Refusal('needs-login');
  return { key, access, alwaysAllowed };
}

export async function replaceKey(userId: string, connector: ConnectorId): Promise<void> {
  await connectDatabase().update(connections).set({ expiresAt: new Date(0) }).where(isConnection(userId, connector));
  await readLogin(userId, connector);
}

export async function markUsed(userId: string, connector: ConnectorId): Promise<void> {
  const used = await connectDatabase()
    .update(connections)
    .set({ lastUsedAt: new Date() })
    .where(and(isConnection(userId, connector), eq(connections.state, 'working')))
    .returning({ id: connections.id });
  if (used.length === 0) throw new Refusal('needs-login');
}

async function endLogin(row: Row): Promise<void> {
  if (!row.sealed) return;
  try {
    const app = APPS[row.connector];
    const tokens = openTokens(row);
    // GitHub ends a login only for a key that still works.
    const live = isExpiring(row) ? await refreshLogin(app, tokens) : { state: 'working' as const, tokens };
    if (live.state === 'working') await app.endLogin(live.tokens);
  } catch (error) {
    console.error('[connectors] end login', row.connector, (error as Error).name);
  }
}

export async function disconnect(userId: string, connector: ConnectorId): Promise<void> {
  await connectConnectorDatabase().transaction(async (transaction) => {
    const isOwn = isConnection(userId, connector);
    const [row] = await transaction.select().from(connections).where(isOwn).for('update');
    if (!row) return;
    await endLogin(row);
    await transaction.delete(connections).where(eq(connections.id, row.id));
  });
}

export async function disconnectAll(userId: string): Promise<void> {
  const rows = await connectDatabase()
    .select({ connector: connections.connector })
    .from(connections)
    .where(eq(connections.userId, userId));
  await Promise.all(rows.map(({ connector }) => disconnect(userId, connector)));
}

async function endIfUnused(id: string): Promise<void> {
  await connectConnectorDatabase().transaction(async (transaction) => {
    const [row] = await transaction.select().from(connections).where(eq(connections.id, id)).for('update');
    if (!row || row.state !== 'working' || !isUnused(row)) return;
    await endLogin(row);
    await transaction.update(connections).set({ ...NO_KEY, state: 'unused' }).where(eq(connections.id, id));
  });
}

export async function endUnused(): Promise<void> {
  const rows = await connectDatabase()
    .select({ id: connections.id })
    .from(connections)
    .where(and(eq(connections.state, 'working'), lt(connections.lastUsedAt, readCutoff())))
    .orderBy(asc(connections.lastUsedAt))
    .limit(MAX_ENDED_PER_RUN);
  for (const { id } of rows) {
    await endIfUnused(id).catch((error) => console.error('[connectors] clean', (error as Error).name));
  }
}
