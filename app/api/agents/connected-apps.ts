import { and, desc, eq, max } from 'drizzle-orm';
import { EDIT_SCOPE, READ_SCOPE } from '../auth/agent-login';
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { isMcpReady } from '../mcp/is-mcp-ready';

const MAX_NAME_LENGTH = 40;

// An app picks its own name.
const cleanName = (name: string | null) => name?.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) || 'An agent';

export interface Caller {
  userId: string;
  client: { id: string; name: string };
  canEdit: boolean;
}

export async function readCaller(claims: { sub?: string; azp?: unknown; scope?: unknown }): Promise<Caller | undefined> {
  const { sub: userId, azp: clientId, scope } = claims;
  if (!userId || typeof clientId !== 'string' || typeof scope !== 'string') return undefined;

  const [consent] = await connectDatabase()
    .select({ scopes: oauthConsent.scopes, name: oauthClient.name, isDisabled: oauthClient.disabled })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)))
    .orderBy(desc(oauthConsent.updatedAt))
    .limit(1);
  const granted = scope.split(' ').filter((name) => consent?.scopes.includes(name));
  if (!consent || consent.isDisabled || !granted.includes(READ_SCOPE)) return undefined;
  return { userId, client: { id: clientId, name: cleanName(consent.name) }, canEdit: granted.includes(EDIT_SCOPE) };
}

const laterOf = (a: Date, b: Date | null) => (b && b > a ? b : a);

export async function listConnectedApps(userId: string) {
  const isOwn = eq(oauthConsent.userId, userId);
  const isSameApp = and(eq(oauthRefreshToken.clientId, oauthConsent.clientId), eq(oauthRefreshToken.userId, userId));
  const rows = await connectDatabase()
    .select({
      id: oauthConsent.clientId,
      name: oauthClient.name,
      scopes: oauthConsent.scopes,
      agreedAt: oauthConsent.updatedAt,
      renewedAt: max(oauthRefreshToken.createdAt),
    })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .leftJoin(oauthRefreshToken, isSameApp)
    .where(isOwn)
    .groupBy(oauthConsent.id, oauthClient.name)
    .orderBy(desc(oauthConsent.updatedAt));
  return rows.map(({ id, name, scopes, agreedAt, renewedAt }) => ({
    id,
    name: cleanName(name),
    canEdit: scopes.includes(EDIT_SCOPE),
    usedAt: laterOf(agreedAt, renewedAt),
  }));
}

export async function hasConnectedApps(userId: string): Promise<boolean> {
  if (!isMcpReady()) return false;
  return (await connectDatabase().$count(oauthConsent, eq(oauthConsent.userId, userId))) > 0;
}

export async function disconnectApp(userId: string, clientId: string): Promise<void> {
  await connectDatabase().transaction(async (transaction) => {
    for (const table of [oauthConsent, oauthAccessToken, oauthRefreshToken]) {
      await transaction.delete(table).where(and(eq(table.userId, userId), eq(table.clientId, clientId)));
    }
  });
}
