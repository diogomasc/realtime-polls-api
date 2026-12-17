import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { useTestApi } from './api.test-helper.ts'
import { polls, options, idempotencyKeys } from '../shared/database/schema.ts'

const { app, db } = useTestApi()
const open = {
  question: 'Votar?',
  startDate: new Date(0),
  endDate: new Date('2099-01-01'),
}

function vote(pollId: string, optionId: string, key?: string) {
  return app.inject({
    method: 'POST',
    url: '/polls/' + pollId + '/votes',
    headers: key === undefined ? {} : { 'idempotency-key': key },
    payload: { optionId },
  })
}

it.each([1, 5, 10, 50])(
  'conta uma vez cada uma das %i chaves em 50 votos concorrentes',
  async (count) => {
    const [poll] = await db.insert(polls).values(open).returning()
    const [first] = await db
      .insert(options)
      .values(['A', 'B', 'C'].map((text) => ({ pollId: poll.id, text })))
      .returning()
    const responses = await Promise.all(
      Array.from({ length: 50 }, (_, index) =>
        vote(poll.id, first.id, 'key-' + (index % count)),
      ),
    )
    const successes = responses.filter((response) => response.statusCode === 200)
    expect(
      successes.map((response) => response.json().votes).sort((a, b) => a - b),
    ).toEqual(Array.from({ length: count }, (_, index) => index + 1))
    for (const response of responses.filter((response) => response.statusCode !== 200)) {
      expect(response.statusCode).toBe(409)
      expect(response.json().code).toBe('IDEMPOTENCY_KEY_ALREADY_PROCESSED')
    }
    expect(await db.select().from(idempotencyKeys)).toHaveLength(count)
    const result = (await app.inject('/polls/' + poll.id)).json()
    expect(result.status).toBe('IN_PROGRESS')
    for (const option of result.options) {
      expect(option.votes).toBe(option.id === first.id ? count : 0)
    }
  },
)

it('libera a reserva após erro, isola escopos e distingue repetição de troca de opção', async () => {
  const [first, second] = await db.insert(polls).values([open, open]).returning()
  const [a, b, c] = await db
    .insert(options)
    .values([
      { pollId: first.id, text: 'A' },
      { pollId: first.id, text: 'B' },
      { pollId: second.id, text: 'C' },
    ])
    .returning()
  const key = randomUUID()
  expect((await vote(randomUUID(), a.id, key)).statusCode).toBe(404)
  expect((await vote(first.id, c.id, key)).statusCode).toBe(404)
  expect(await db.select().from(idempotencyKeys)).toHaveLength(0)
  expect((await vote(first.id, a.id, key)).statusCode).toBe(200)
  expect((await vote(first.id.toUpperCase(), a.id.toUpperCase(), key)).statusCode).toBe(
    409,
  )
  const mismatch = await vote(first.id, b.id, key)
  expect(mismatch.statusCode).toBe(422)
  expect(mismatch.json().code).toBe('IDEMPOTENCY_KEY_MISMATCH')
  expect((await vote(second.id, c.id, key)).statusCode).toBe(200)
})

it('recusa chaves ausentes ou inválidas e votos fora do período', async () => {
  for (const key of [undefined, ' ', 'a'.repeat(256)]) {
    expect((await vote(randomUUID(), randomUUID(), key)).statusCode).toBe(400)
  }
  const closed = await db
    .insert(polls)
    .values([
      { ...open, endDate: new Date(1) },
      { ...open, startDate: new Date('2098-01-01') },
    ])
    .returning()
  for (const poll of closed) {
    expect((await vote(poll.id, randomUUID(), 'abc')).statusCode).toBe(409)
  }
  expect(await db.select().from(idempotencyKeys)).toHaveLength(0)
})
