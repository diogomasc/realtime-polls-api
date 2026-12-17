import { defineConfig, configDefaults } from 'vitest/config'

export const databaseTests = ['src/**/*.db.test.ts', 'src/polls/routes/**/*.test.ts']

export default defineConfig({
  test: {
    environment: 'node',
    exclude: [...configDefaults.exclude, ...databaseTests, '**/*.smoke.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['**/*.test.ts', 'src/tests/**'],
    },
  },
})
