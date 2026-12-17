import Fastify from 'fastify'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import type { readEnv } from './env.ts'
import { registerApp } from './app.ts'
import { developmentLogging } from './development-logging.ts'

export async function createServer(env: ReturnType<typeof readEnv>) {
  const app = Fastify(
    env.NODE_ENV === 'development'
      ? developmentLogging
      : { logger: env.NODE_ENV === 'production' },
  )
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
  })
  const db = drizzle(pool)
  pool.on('error', () => app.log.error('Falha em conexão ociosa do PostgreSQL'))
  app.addHook('onClose', async () => {
    await pool.end()
  })
  await registerApp(app, {
    db,
    async checkDatabase() {
      await db.execute(sql`select 1`)
    },
  })
  return app
}
