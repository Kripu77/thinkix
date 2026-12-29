import { and, eq, inArray, or } from 'drizzle-orm';
import { account } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { plans } from '../db/plan-schema';
import { isProOpen } from './is-pro-open';
import { isLive } from './sponsor';

export { saveSponsor, saveSponsorEvent } from './sponsor';
export { cancelSubscriptions, saveStripeEvent } from './subscription';

const findGitHubIds = (userId: string) =>
  connectDatabase()
    .select({ id: account.accountId })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'github')));

const isOwnSponsorship = (userId: string) =>
  and(eq(plans.source, 'sponsor'), inArray(plans.ownerId, findGitHubIds(userId)));

const findLivePlans = (userId: string) =>
  connectDatabase()
    .select()
    .from(plans)
    .where(and(isLive(), or(isOwnSponsorship(userId), eq(plans.userId, userId))));

export interface Pro {
  payer: string;
  since: Date;
  paidUntil?: Date;
}

export async function findPro(userId: string): Promise<Pro | undefined> {
  if (!isProOpen()) return undefined;
  const paid = (await findLivePlans(userId)).flatMap((plan) => (plan.proSince ? [{ ...plan, since: plan.proSince }] : []));
  const [first] = paid.sort((a, b) => a.since.getTime() - b.since.getTime());
  if (!first) return undefined;
  const { source, ownerId, since, paidUntil } = first;
  return { payer: `${source}:${ownerId}`, since, paidUntil: paidUntil ?? undefined };
}

export async function readSupport(userId: string) {
  const [gitHubIds, livePlans] = await Promise.all([findGitHubIds(userId), findLivePlans(userId)]);
  // Whoever pays through Stripe must be able to cancel, even with Pro closed.
  const stripe = livePlans.find(({ source }) => source === 'stripe');
  const pro = stripe ?? (isProOpen() ? livePlans.find(({ proSince }) => proSince) : undefined);
  return {
    hasGitHub: gitHubIds.length > 0,
    isSupporter: livePlans.some(({ source }) => source === 'sponsor'),
    pro: pro && { source: pro.source, state: pro.state, paidUntil: pro.paidUntil, endsAt: pro.endsAt },
  };
}
