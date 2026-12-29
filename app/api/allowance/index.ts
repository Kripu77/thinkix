import { randomUUID } from 'node:crypto';
import { and, eq, gt, lte, min, sql } from 'drizzle-orm';
import { RUNNING_SECONDS } from '../agent/reply-store';
import { aiHolds, aiLedger, aiUsage } from '../db/ai-schema';
import { user } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { MONTHLY_LIMITS } from './limits';
import { findMonth, type Month } from './month';
import type { StepRecord } from '../agent/models';

export type Plan = 'guest' | 'free' | 'pro';
interface Member {
  id: string;
  userId: string;
  since: Date;
}

export type Person =
  | { plan: 'guest'; id: string }
  | ({ plan: 'free' } & Member)
  | ({ plan: 'pro'; name: string; paidUntil?: Date } & Member);

export interface Allowance {
  plan: Plan;
  limit: bigint;
  used: bigint;
  resetsAt?: Date;
}

export interface OpenRequest {
  hold: bigint;
  save: (records: StepRecord[], replyId?: string) => Promise<void>;
  close: () => Promise<void>;
}

type OpenResult = { allowance: Allowance & { resetsAt: Date } } & (
  | { status: 'open'; request: OpenRequest }
  | { status: 'used-up' | 'busy' }
);

type Usage = typeof aiUsage.$inferSelect;
type Queries = Pick<ReturnType<typeof connectDatabase>, 'select'>;

const sum = (amounts: bigint[]) => amounts.reduce((total, amount) => total + amount, 0n);

const toAllowance = ({ plan, used, endsAt }: Usage) => ({
  plan,
  limit: MONTHLY_LIMITS[plan],
  used,
  resetsAt: endsAt,
});

async function findRunningMonth(queries: Queries, person: Person, now: Date): Promise<Month | undefined> {
  const [running] = await queries
    .select({ startsAt: aiUsage.startsAt, endsAt: aiUsage.endsAt })
    .from(aiUsage)
    .where(and(eq(aiUsage.personId, person.id), eq(aiUsage.plan, person.plan), gt(aiUsage.endsAt, now)))
    .orderBy(aiUsage.startsAt)
    .limit(1);
  if (running) return running;
  const start = await findStart(queries, person);
  return start && findMonth(start, stayInPaidMonth(person, now));
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Months reset at midnight, so the paid time runs into one more.
function stayInPaidMonth(person: Person, now: Date): Date {
  if (person.plan !== 'pro' || !person.paidUntil) return now;
  return new Date(Math.min(now.getTime(), person.paidUntil.getTime() - DAY_MS));
}

async function findStart(queries: Queries, person: Person): Promise<Date | undefined> {
  if (person.plan !== 'guest') return person.since;
  const [first] = await queries
    .select({ startsAt: min(aiUsage.startsAt) })
    .from(aiUsage)
    .where(and(eq(aiUsage.personId, person.id), eq(aiUsage.plan, 'guest')));
  return first.startsAt ?? undefined;
}

async function saveRecords(usageId: string, requestId: string, records: StepRecord[], replyId?: string) {
  if (records.length === 0) return;
  const rows = records.map(({ tokens, ...record }) => ({ ...record, ...tokens, usageId, requestId, replyId }));
  await connectDatabase().transaction(async (tx) => {
    const added = await tx.insert(aiLedger).values(rows).onConflictDoNothing().returning({ cost: aiLedger.cost });
    const cost = sum(added.map((row) => row.cost));
    await tx
      .update(aiUsage)
      .set({ used: sql`${aiUsage.used} + ${cost}` })
      .where(eq(aiUsage.id, usageId));
  });
}

async function closeRequest(requestId: string): Promise<void> {
  await connectDatabase().delete(aiHolds).where(eq(aiHolds.requestId, requestId));
}

export async function openRequest(person: Person, need: bigint): Promise<OpenResult> {
  return connectDatabase().transaction(async (tx) => {
    if (person.plan !== 'guest') {
      const [found] = await tx.select({ id: user.id }).from(user).where(eq(user.id, person.userId)).for('key share');
      if (!found) throw new Error('The account was deleted.');
    }
    const now = new Date();
    const month = (await findRunningMonth(tx, person, now)) ?? findMonth(now, now);
    // Setting used to itself locks the row, new or not.
    const [usage] = await tx
      .insert(aiUsage)
      .values({ plan: person.plan, personId: person.id, ...month })
      .onConflictDoUpdate({
        target: [aiUsage.personId, aiUsage.plan, aiUsage.startsAt],
        set: { used: sql`${aiUsage.used}` },
      })
      .returning();
    const allowance = toAllowance(usage);

    await tx.delete(aiHolds).where(and(eq(aiHolds.usageId, usage.id), lte(aiHolds.expiresAt, now)));
    const left = allowance.limit - allowance.used;
    if (left <= 0) return { status: 'used-up', allowance };

    const holds = await tx.select({ amount: aiHolds.amount }).from(aiHolds).where(eq(aiHolds.usageId, usage.id));
    const isFree = need <= left - sum(holds.map((hold) => hold.amount));
    if (!isFree && holds.length > 0) return { status: 'busy', allowance };

    const id = randomUUID();
    const hold = isFree ? need : left;
    const expiresAt = new Date(now.getTime() + RUNNING_SECONDS * 1000);
    await tx.insert(aiHolds).values({ requestId: id, usageId: usage.id, amount: hold, expiresAt });
    return {
      status: 'open',
      allowance,
      request: {
        hold,
        save: (records, replyId) => saveRecords(usage.id, id, records, replyId),
        close: () => closeRequest(id),
      },
    };
  });
}

export async function readAllowance(person: Person): Promise<Allowance> {
  const database = connectDatabase();
  const unused = { plan: person.plan, limit: MONTHLY_LIMITS[person.plan], used: 0n };
  const month = await findRunningMonth(database, person, new Date());
  if (!month) return unused;

  const { startsAt, endsAt } = month;
  const [usage] = await database
    .select()
    .from(aiUsage)
    .where(and(eq(aiUsage.personId, person.id), eq(aiUsage.plan, person.plan), eq(aiUsage.startsAt, startsAt)));
  return usage ? toAllowance(usage) : { ...unused, resetsAt: endsAt };
}

export async function clearPerson(userId: string): Promise<void> {
  await connectDatabase()
    .update(aiUsage)
    .set({ personId: null })
    .where(and(eq(aiUsage.personId, userId), eq(aiUsage.plan, 'free')));
}
