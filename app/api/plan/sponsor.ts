import { and, gt, isNull, lte, ne, not, or, sql, type SQL } from 'drizzle-orm';
import { connectDatabase } from '../db/client';
import { plans, webhookEvents } from '../db/plan-schema';

const PRO_CENTS_A_MONTH = 500;

const STATES = {
  created: 'active',
  tier_changed: 'active',
  still_active: 'active',
  pending_cancellation: 'ending',
  cancelled: 'ended',
} as const;

export interface Sponsor {
  gitHubId: number;
  change: keyof typeof STATES;
  cents: number;
  isOneTime: boolean;
  endsAt?: Date;
  paidAt?: Date;
}

type Queries = Pick<ReturnType<typeof connectDatabase>, 'insert'>;

export const isLive = () =>
  and(ne(plans.state, 'ended'), or(isNull(plans.endsAt), gt(plans.endsAt, new Date()))) as SQL;

function mayReplace({ change, isOneTime }: Sponsor): SQL | undefined {
  if (isOneTime && change === 'created') return not(isLive());
  if (change === 'tier_changed' || change === 'pending_cancellation') return ne(plans.state, 'ended');
  // GitHub's list does not say who has already cancelled.
  if (change === 'still_active') return or(ne(plans.state, 'ending'), lte(plans.endsAt, new Date()));
}

export async function saveSponsor(queries: Queries, sponsor: Sponsor): Promise<void> {
  const { gitHubId, change, cents, isOneTime, endsAt = null, paidAt = new Date() } = sponsor;
  const state = STATES[change];
  const buysPro = state !== 'ended' && !isOneTime && cents >= PRO_CENTS_A_MONTH;
  await queries
    .insert(plans)
    .values({ source: 'sponsor', ownerId: String(gitHubId), state, endsAt, proSince: buysPro ? paidAt : null })
    .onConflictDoUpdate({
      target: [plans.source, plans.ownerId],
      set: { state, endsAt, proSince: buysPro ? sql`coalesce(${plans.proSince}, excluded.pro_since)` : null },
      setWhere: mayReplace(sponsor),
    });
}

export async function saveSponsorEvent(deliveryId: string, sponsor: Sponsor): Promise<void> {
  await connectDatabase().transaction(async (tx) => {
    const [event] = await tx
      .insert(webhookEvents)
      .values({ id: `github:${deliveryId}` })
      .onConflictDoNothing()
      .returning();
    if (event) await saveSponsor(tx, sponsor);
  });
}
