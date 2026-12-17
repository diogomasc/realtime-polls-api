import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'
import { readEnv } from './src/env.ts'

if (existsSync('.env')) {
  process.loadEnvFile('.env')
}
const env = readEnv(process.env)

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/shared/database/schema.ts',
  out: './drizzle',
  dbCredentials: { url: env.DATABASE_URL },
})
