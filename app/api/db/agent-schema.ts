import { pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

export const agentBoards = pgTable(
  'agent_boards',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    roomId: text('room_id').notNull(),
    name: text('name').notNull(),
    personName: text('person_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.roomId)],
);
