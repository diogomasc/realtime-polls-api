import Fastify from 'fastify'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import { readEnv } from './env.ts'
import { registerApp } from './app.ts'
import { developmentLogging } from './development-logging.ts'

const env = readEnv(process.env)
const app = Fastify(
  env.NODE_ENV === 'development' ? developmentLogging : { logger: true },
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

try {
  await registerApp(app, {
    db,
    async checkDatabase() {
      await db.execute(sql`select 1`)
    },
  })
  await app.listen({ host: env.HOST, port: env.PORT })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await app.close()
    })
  }
} catch (error) {
  app.log.error(error)
  await app.close()
  process.exitCode = 1
}
