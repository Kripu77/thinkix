import { pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const plans = pgTable(
  'plans',
  {
    source: text('source', { enum: ['sponsor', 'stripe'] }).notNull(),
    ownerId: text('owner_id').notNull(),
    state: text('state', { enum: ['active', 'ending', 'ended'] }).notNull(),
    proSince: time('pro_since'),
    endsAt: time('ends_at'),
  },
  (table) => [primaryKey({ columns: [table.source, table.ownerId] })],
);

export const webhookEvents = pgTable('webhook_events', {
  id: text('id').primaryKey(),
  receivedAt: time('received_at').notNull().defaultNow(),
});
