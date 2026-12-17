import { defineConfig } from 'vitest/config'
import databaseConfig from './vitest.db.config.ts'

export default defineConfig({
  test: { ...databaseConfig.test, include: ['src/**/*.test.ts'] },
})
