import { eq } from 'drizzle-orm'
import { it, expect } from 'vitest'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'
import { randomUUID } from 'node:crypto'
import { readEnv } from '../../env.ts'
import { idempotencyKeys } from './schema.ts'

it('reserva uma chave uma vez por escopo no PostgreSQL de testes', async () => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Exige ambiente de testes')
  }
  const env = readEnv(process.env)
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 2000,
  })
  try {
    const db = drizzle(pool)
    const { rows } = await pool.query(
      'select current_database() as name, current_user as role',
    )
    expect(rows[0]).toEqual({ name: 'enquete_api_test', role: 'enquete_test' })
    await migrate(db, { migrationsFolder: './drizzle' })
    const key = randomUUID()
    const row = { scope: 'polls:vote:a', key, requestHash: 'a'.repeat(64) }
    await db.transaction(async (tx) => {
      const first = await tx
        .insert(idempotencyKeys)
        .values(row)
        .onConflictDoNothing()
        .returning()
      const repeated = await tx
        .insert(idempotencyKeys)
        .values(row)
        .onConflictDoNothing()
        .returning()
      const other = await tx
        .insert(idempotencyKeys)
        .values({ ...row, scope: 'polls:vote:b' })
        .onConflictDoNothing()
        .returning()
      expect(first).toHaveLength(1)
      expect(repeated).toHaveLength(0)
      expect(other).toHaveLength(1)
      await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.key, key))
    })
  } finally {
    await pool.end()
  }
})
