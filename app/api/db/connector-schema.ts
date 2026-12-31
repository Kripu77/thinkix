import { sql } from 'drizzle-orm';
import { integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import type { Access, ConnectorId } from '../../../features/connectors/catalog';
import { user } from './auth-schema';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const connections = pgTable(
  'connections',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    connector: text('connector').$type<ConnectorId>().notNull(),
    access: text('access').$type<Access>().notNull(),
    accountName: text('account_name'),
    alwaysAllowed: text('always_allowed')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    sealed: text('sealed'),
    keyVersion: integer('key_version'),
    expiresAt: time('expires_at'),
    lastUsedAt: time('last_used_at').notNull(),
    state: text('state', { enum: ['working', 'ended', 'unused'] }).notNull(),
    connectedAt: time('connected_at').notNull(),
  },
  (table) => [unique().on(table.userId, table.connector)],
);
