import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach } from 'vitest'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { readEnv } from '../../env.ts'

export function useTestDatabase() {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Exige ambiente de testes')
  }
  const schema = 'test_' + randomUUID().replaceAll('-', '')
  const pool = new Pool({
    connectionString: readEnv(process.env).DATABASE_URL,
    options: '-c search_path=' + schema,
    connectionTimeoutMillis: 5000,
  })
  const db = drizzle(pool)
  let created = false
  beforeAll(async () => {
    const { rows } = await pool.query(
      'select current_database() as name, current_user as role',
    )
    if (rows[0].name !== 'enquete_api_test' || rows[0].role !== 'enquete_test') {
      throw new Error('Banco incorreto')
    }
    await pool.query('create schema ' + schema)
    created = true
    await migrate(db, { migrationsFolder: './drizzle', migrationsSchema: schema })
  })
  beforeEach(async () => {
    await pool.query('truncate polls, options, idempotency_keys')
  })
  afterAll(async () => {
    try {
      if (created) {
        await pool.query('drop schema ' + schema + ' cascade')
      }
    } finally {
      await pool.end()
    }
  })
  return db
}
