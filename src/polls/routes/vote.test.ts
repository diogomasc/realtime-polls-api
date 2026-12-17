import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'
import { idempotencyKeys } from '../../shared/database/schema.ts'

const { app, db } = useTestApi()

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
    const poll = await makePoll(db, 'STARTED')
    const [first] = poll.options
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
  const first = await makePoll(db, 'STARTED')
  const second = await makePoll(db, 'STARTED')
  const [firstOption, alternative] = first.options
  const [otherOption] = second.options
  const key = randomUUID()
  expect((await vote(randomUUID(), firstOption.id, key)).statusCode).toBe(404)
  expect((await vote(first.id, otherOption.id, key)).statusCode).toBe(404)
  expect(await db.select().from(idempotencyKeys)).toHaveLength(0)
  expect((await vote(first.id, firstOption.id, key)).statusCode).toBe(200)
  expect(
    (await vote(first.id.toUpperCase(), firstOption.id.toUpperCase(), key)).statusCode,
  ).toBe(409)
  const mismatch = await vote(first.id, alternative.id, key)
  expect(mismatch.statusCode).toBe(422)
  expect(mismatch.json().code).toBe('IDEMPOTENCY_KEY_MISMATCH')
  expect((await vote(second.id, otherOption.id, key)).statusCode).toBe(200)
})

it('recusa chaves ausentes ou inválidas e votos fora do período', async () => {
  for (const key of [undefined, ' ', 'a'.repeat(256)]) {
    expect((await vote(randomUUID(), randomUUID(), key)).statusCode).toBe(400)
  }
  for (const status of ['FINISHED', 'NOT_STARTED'] as const) {
    const poll = await makePoll(db, status)
    expect((await vote(poll.id, poll.options[0].id, 'abc')).statusCode).toBe(409)
  }
  expect(await db.select().from(idempotencyKeys)).toHaveLength(0)
})
