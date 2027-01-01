import { customType, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

const time = (name: string) => timestamp(name, { withTimezone: true });
const bytes = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' });

export const boards = pgTable(
  'boards',
  {
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    docId: uuid('doc_id').notNull(),
    doc: bytes('doc'),
    name: text('name').notNull(),
    version: uuid('version').notNull(),
    updatedAt: time('updated_at').notNull(),
    deletedAt: time('deleted_at'),
  },
  (table) => [primaryKey({ columns: [table.ownerId, table.id] })],
);

export const collections = pgTable('collections', {
  ownerId: text('owner_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  doc: bytes('doc').notNull(),
  version: uuid('version').notNull(),
  updatedAt: time('updated_at').notNull(),
});
