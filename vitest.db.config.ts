import { defineConfig } from 'vitest/config'
import unitConfig, { databaseTests } from './vitest.config.ts'
import { parseEnv } from 'node:util'
import { readFileSync } from 'node:fs'
import { readEnv } from './src/env.ts'

const source = parseEnv(readFileSync('.env.test', 'utf8'))
const env = readEnv({ ...source, NODE_ENV: 'test' })

export default defineConfig({
  test: {
    include: databaseTests,
    exclude: ['**/*.smoke.test.ts'],
    coverage: unitConfig.test?.coverage,
    env: { NODE_ENV: 'test', TEST_DATABASE_URL: env.DATABASE_URL },
  },
})
