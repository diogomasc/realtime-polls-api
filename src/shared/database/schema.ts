import { sql } from 'drizzle-orm'
import {
  pgTable,
  primaryKey,
  timestamp,
  varchar,
  uuid,
  integer,
  index,
  check,
} from 'drizzle-orm/pg-core'

export const polls = pgTable(
  'polls',
  {
    id: uuid().defaultRandom().primaryKey(),
    question: varchar().notNull(),
    startDate: timestamp('start_date', { withTimezone: true }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('valid_period', sql`${table.startDate} < ${table.endDate}`),
    check('nonempty_question', sql`length(trim(${table.question})) > 0`),
  ],
)

export const options = pgTable(
  'options',
  {
    id: uuid().defaultRandom().primaryKey(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    text: varchar().notNull(),
    votes: integer().notNull().default(0),
  },
  (table) => [
    index('options_poll_idx').on(table.pollId),
    check('nonnegative_votes', sql`${table.votes} >= 0`),
    check('nonempty_text', sql`length(trim(${table.text})) > 0`),
  ],
)

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    scope: varchar('scope', { length: 255 }).notNull(),
    key: varchar('key', { length: 255 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.scope, table.key] })],
)
