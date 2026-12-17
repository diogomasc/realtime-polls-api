import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import { useTestApi } from './api.test-helper.ts'
import { polls, options } from '../shared/database/schema.ts'

const { db, app } = useTestApi()
let baseUrl: string

beforeAll(async () => {
  baseUrl = await app.listen({ port: 0, host: '127.0.0.1' })
})

async function subscribe(pollId: string, signal: AbortSignal) {
  const result = await fetch(baseUrl + '/polls/' + pollId + '/events', { signal })
  expect(result.headers.get('content-type')).toContain('text/event-stream')
  const reader = result.body!.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  return async () => {
    while (!pending.includes('\n\n')) {
      const chunk = await reader.read()
      if (chunk.done) {
        return null
      }
      pending += decoder.decode(chunk.value, { stream: true })
    }
    const end = pending.indexOf('\n\n')
    const event = pending.slice(0, end)
    pending = pending.slice(end + 2)
    expect(event).toMatch(/^event: poll.updated\ndata: /)
    return JSON.parse(event.split('data: ')[1])
  }
}

it('recusa assinatura de enquete ausente', async () => {
  expect((await fetch(baseUrl + '/polls/' + randomUUID() + '/events')).status).toBe(404)
})

it('atualiza dois clientes após commit, isola enquetes e encerra o canal na exclusão', async ({
  onTestFinished,
}) => {
  const controller = new AbortController()
  onTestFinished(() => controller.abort())
  const open = {
    question: 'Qual?',
    startDate: new Date(0),
    endDate: new Date('2099-01-01'),
  }
  const [poll, other] = await db.insert(polls).values([open, open]).returning()
  const [option, another] = await db
    .insert(options)
    .values([poll, other].map((row) => ({ pollId: row.id, text: 'A' })))
    .returning()
  const first = await subscribe(poll.id, controller.signal)
  const second = await subscribe(poll.id, controller.signal)
  const isolated = await subscribe(other.id, controller.signal)
  for (const read of [first, second, isolated]) {
    expect((await read()).totalVotes).toBe(0)
  }
  const vote = (key: string, optionId = option.id) =>
    app.inject({
      method: 'POST',
      url: '/polls/' + poll.id + '/votes',
      headers: { 'idempotency-key': key },
      payload: { optionId },
    })
  expect((await vote('invalid', another.id)).statusCode).toBe(404)
  const retries = await Promise.all(Array.from({ length: 50 }, () => vote('repeat')))
  expect(retries.filter((response) => response.statusCode === 200)).toHaveLength(1)
  for (const read of [first, second]) {
    expect(await read()).toMatchObject({
      pollId: poll.id,
      totalVotes: 1,
      options: [{ id: option.id, votes: 1 }],
    })
  }
  expect((await vote('new')).statusCode).toBe(200)
  expect((await first()).totalVotes).toBe(2)
  expect((await second()).totalVotes).toBe(2)
  const reconnect = await subscribe(poll.id, controller.signal)
  expect((await reconnect()).totalVotes).toBe(2)
  for (const row of [poll, other]) {
    await app.inject({ method: 'DELETE', url: '/polls/' + row.id })
  }
  for (const read of [first, second, reconnect, isolated]) {
    expect(await read()).toBeNull()
  }
})
