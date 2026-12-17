import { pgTable, primaryKey, timestamp, varchar } from 'drizzle-orm/pg-core'

// A reserva e o voto deverão compartilhar a mesma transação.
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
