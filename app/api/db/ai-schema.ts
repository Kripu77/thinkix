import { sql } from 'drizzle-orm';
import { bigint, date, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });
const nanoDollars = (name: string) => bigint(name, { mode: 'bigint' });

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    plan: text('plan', { enum: ['guest', 'free', 'pro'] }).notNull(),
    personId: text('person_id'),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at').notNull(),
    used: nanoDollars('used').notNull().default(sql`0`),
  },
  (table) => [unique().on(table.personId, table.plan, table.startsAt)],
);

export const aiLedger = pgTable(
  'ai_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usageId: uuid('usage_id')
      .notNull()
      .references(() => aiUsage.id),
    requestId: uuid('request_id').notNull(),
    replyId: text('reply_id'),
    step: integer('step').notNull(),
    kind: text('kind', { enum: ['model', 'summary', 'search'] }).notNull(),
    attempt: integer('attempt').notNull(),
    provider: text('provider').notNull(),
    model: text('model'),
    input: integer('input').notNull(),
    cacheRead: integer('cache_read').notNull(),
    cacheWrite5m: integer('cache_write_5m').notNull(),
    cacheWrite1h: integer('cache_write_1h').notNull(),
    output: integer('output').notNull(),
    cost: nanoDollars('cost').notNull(),
    priceDate: date('price_date').notNull(),
    outcome: text('outcome', { enum: ['finished', 'stopped', 'failed'] }).notNull(),
    startedAt: time('started_at').notNull(),
  },
  (table) => [
    unique().on(table.requestId, table.step, table.kind, table.attempt),
    index().on(table.usageId),
  ],
);

export const aiHolds = pgTable(
  'ai_holds',
  {
    requestId: uuid('request_id').primaryKey(),
    usageId: uuid('usage_id')
      .notNull()
      .references(() => aiUsage.id),
    amount: nanoDollars('amount').notNull(),
    expiresAt: time('expires_at').notNull(),
  },
  (table) => [index().on(table.usageId)],
);
