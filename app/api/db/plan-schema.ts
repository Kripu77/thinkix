import { index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const plans = pgTable(
  'plans',
  {
    source: text('source', { enum: ['sponsor', 'stripe'] }).notNull(),
    ownerId: text('owner_id').notNull(),
    userId: text('user_id'),
    state: text('state', { enum: ['active', 'past_due', 'ending', 'ended'] }).notNull(),
    proSince: time('pro_since'),
    paidUntil: time('paid_until'),
    endsAt: time('ends_at'),
  },
  (table) => [primaryKey({ columns: [table.source, table.ownerId] }), index().on(table.userId)],
);

export const stripeCustomers = pgTable('stripe_customers', {
  userId: text('user_id').primaryKey(),
  customerId: text('customer_id').notNull(),
});

export const checkouts = pgTable('checkouts', {
  id: uuid('id').primaryKey(),
  userId: text('user_id').notNull(),
  priceId: text('price_id').notNull(),
  returnTo: text('return_to').notNull(),
  sessionId: text('session_id'),
  startedAt: time('started_at').notNull().defaultNow(),
});

export const webhookEvents = pgTable('webhook_events', {
  id: text('id').primaryKey(),
  receivedAt: time('received_at').notNull().defaultNow(),
});
