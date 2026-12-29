import { randomUUID } from 'node:crypto';
import { and, eq, inArray, lte, min, sql } from 'drizzle-orm';
import { RUNNING_SECONDS } from '../agent/reply-store';
import { aiHolds, aiLedger, aiUsage } from '../db/ai-schema';
import { connectDatabase } from '../db/client';
import { MONTHLY_LIMITS } from './limits';
import { findMonth } from './month';
import type { StepRecord } from './step-record';

export type Plan = 'guest' | 'free' | 'pro';
export type Person = { plan: 'guest'; id: string } | { plan: 'free' | 'pro'; id: string; since: Date };

export interface Allowance {
  plan: Plan;
  limit: bigint;
  used: bigint;
  resetsAt?: Date;
}

export interface OpenRequest {
  id: string;
  hold: bigint;
  save: (records: StepRecord[], replyId?: string) => Promise<void>;
  close: () => Promise<Allowance>;
}

type OpenResult =
  | { status: 'open'; request: OpenRequest; allowance: Allowance }
  | { status: 'used-up' | 'busy'; allowance: Allowance };

type Usage = typeof aiUsage.$inferSelect;
type Queries = Pick<ReturnType<typeof connectDatabase>, 'select'>;

const sum = (amounts: bigint[]) => amounts.reduce((total, amount) => total + amount, BigInt(0));

const toAllowance = ({ plan, used, endsAt }: Usage): Allowance => ({
  plan,
  limit: MONTHLY_LIMITS[plan],
  used,
  resetsAt: endsAt,
});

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

async function closeRequest(usageId: string, requestId: string): Promise<Allowance> {
  const database = connectDatabase();
  await database.delete(aiHolds).where(eq(aiHolds.requestId, requestId));
  const [usage] = await database.select().from(aiUsage).where(eq(aiUsage.id, usageId));
  return toAllowance(usage);
}

export async function openRequest(person: Person, need: bigint): Promise<OpenResult> {
  return connectDatabase().transaction(async (tx) => {
    const now = new Date();
    const month = findMonth((await findStart(tx, person)) ?? now, now);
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
        id,
        hold,
        save: (records, replyId) => saveRecords(usage.id, id, records, replyId),
        close: () => closeRequest(usage.id, id),
      },
    };
  });
}

export async function readAllowance(person: Person): Promise<Allowance> {
  const database = connectDatabase();
  const unused = { plan: person.plan, limit: MONTHLY_LIMITS[person.plan], used: BigInt(0) };
  const start = await findStart(database, person);
  if (!start) return unused;

  const { startsAt, endsAt } = findMonth(start, new Date());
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
    .where(and(eq(aiUsage.personId, userId), inArray(aiUsage.plan, ['free', 'pro'])));
}
