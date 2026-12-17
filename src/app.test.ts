import Fastify from 'fastify'
import { it, expect, vi } from 'vitest'
import { registerApp } from './app.ts'

import { drizzle } from 'drizzle-orm/node-postgres'
const db = drizzle.mock()
it('mantém a API viva mesmo se o banco estiver indisponível', async ({
  onTestFinished,
}) => {
  const app = Fastify()
  onTestFinished(async () => {
    await app.close()
  })
  const checkDatabase = vi.fn(async () => {
    throw new Error('detalhe interno')
  })
  await registerApp(app, { db, checkDatabase })
  const health = await app.inject('/health')
  expect(health.statusCode).toBe(200)
  expect(health.json()).toEqual({ status: 'ok' })
  expect(checkDatabase).not.toHaveBeenCalled()
  const ready = await app.inject('/ready')
  expect(ready.statusCode).toBe(503)
  expect(ready.json()).toEqual({ status: 'unavailable' })
})

it('documenta os dois endpoints e sinaliza prontidão', async ({ onTestFinished }) => {
  const app = Fastify()
  onTestFinished(async () => {
    await app.close()
  })
  await registerApp(app, { db, checkDatabase: async () => {} })
  const ready = await app.inject('/ready')
  expect(ready.statusCode).toBe(200)
  expect(ready.json()).toEqual({ status: 'ready' })
  const spec = await app.inject('/docs/json')
  expect(spec.statusCode).toBe(200)
  expect(Object.keys(spec.json().paths)).toEqual(
    expect.arrayContaining(['/health', '/ready']),
  )
})
