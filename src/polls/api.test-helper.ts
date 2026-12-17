import Fastify from 'fastify'
import { beforeAll, afterAll } from 'vitest'
import { registerApp } from '../app.ts'
import { useTestDatabase } from '../shared/database/test-database.test-helper.ts'

export function useTestApi() {
  const db = useTestDatabase()
  const app = Fastify()
  beforeAll(async () => {
    await registerApp(app, { db, checkDatabase: async () => {} })
  })
  afterAll(async () => {
    await app.close()
  })
  return { app, db }
}
