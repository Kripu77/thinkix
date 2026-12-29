import { and, eq, inArray } from 'drizzle-orm';
import { account } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { plans } from '../db/plan-schema';
import { isLive } from './sponsor';

export { saveSponsor, saveSponsorEvent } from './sponsor';

const isProOpen = () => process.env.PRO_OPEN === 'true';

const findGitHubIds = (userId: string) =>
  connectDatabase()
    .select({ id: account.accountId })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'github')));

const findLivePlans = (userId: string) =>
  connectDatabase()
    .select()
    .from(plans)
    .where(and(isLive(), eq(plans.source, 'sponsor'), inArray(plans.ownerId, findGitHubIds(userId))));

export interface Pro {
  payer: string;
  since: Date;
}

export async function findPro(userId: string): Promise<Pro | undefined> {
  if (!isProOpen()) return undefined;
  const paid = (await findLivePlans(userId)).flatMap(({ source, ownerId, proSince }) =>
    proSince ? [{ payer: `${source}:${ownerId}`, since: proSince }] : [],
  );
  return paid.sort((a, b) => a.since.getTime() - b.since.getTime())[0];
}

export async function readSupport(userId: string) {
  const [gitHubIds, livePlans] = await Promise.all([findGitHubIds(userId), findLivePlans(userId)]);
  return { hasGitHub: gitHubIds.length > 0, isSupporter: livePlans.length > 0 };
}
