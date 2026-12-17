import Fastify from 'fastify'
import { it, expect, vi } from 'vitest'
import { drizzle } from 'drizzle-orm/node-postgres'
import { registerApp } from './app.ts'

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

it('documenta as rotas, a chave obrigatória e o fluxo SSE e sinaliza prontidão', async ({
  onTestFinished,
}) => {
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
  const paths = spec.json().paths
  expect(Object.keys(paths)).toEqual(
    expect.arrayContaining([
      '/health',
      '/ready',
      '/polls',
      '/polls/{id}',
      '/polls/{id}/options',
    ]),
  )
  expect(paths['/polls/{id}/votes'].post.parameters).toContainEqual(
    expect.objectContaining({ name: 'idempotency-key', in: 'header', required: true }),
  )
  expect(paths['/polls/{id}/events'].get.responses[200].content).toHaveProperty(
    'text/event-stream',
  )
})

it('agrupa todas as operações e documenta respostas JSON e SSE no Swagger', async ({
  onTestFinished,
}) => {
  const app = Fastify()
  onTestFinished(async () => {
    await app.close()
  })
  await registerApp(app, { db, checkDatabase: async () => {} })
  const spec = (await app.inject('/docs/json')).json()
  const tags = spec.tags?.map((tag: { name: string }) => tag.name)
  expect(tags).toEqual(['Enquetes', 'Opções', 'Votação', 'Tempo real', 'Saúde'])
  const operations = Object.values<
    Record<string, { operationId: string; tags: string[] }>
  >(spec.paths).flatMap((path) => Object.values(path))
  expect(operations).toHaveLength(10)
  expect(new Set(operations.map((operation) => operation.operationId)).size).toBe(10)
  for (const operation of operations) {
    expect(operation.operationId).toBeTruthy()
    expect(tags).toContain(operation.tags[0])
  }
  const events = spec.paths['/polls/{id}/events'].get.responses
  expect(events[404].content).toHaveProperty('application/json')
  expect(events[200].content['text/event-stream'].schema.example).toContain(
    'event: poll.updated',
  )
  expect(spec.paths['/polls/{id}'].delete.responses[204].content).toBeUndefined()
  expect((await app.inject('/docs/')).body).toContain('<title>API de Enquetes')
})
