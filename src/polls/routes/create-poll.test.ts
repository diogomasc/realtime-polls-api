import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePollInput } from '../../tests/factories/make-poll-input.ts'
import { simulateOptionFailure } from '../../tests/simulate-option-failure.ts'
import { polls } from '../../shared/database/schema.ts'

const { app, db } = useTestApi()
const future = makePollInput()
const create = (payload: object) => app.inject({ method: 'POST', url: '/polls', payload })

it.each([3, 100])('cria e consulta uma enquete com %i opções', async (count) => {
  const result = await create({
    ...future,
    options: Array.from({ length: count }, (_, index) => String(index)),
  })
  expect(result.statusCode).toBe(201)
  const poll = result.json()
  expect(poll.status).toBe('NOT_STARTED')
  expect(poll.options).toHaveLength(count)
  expect(poll.options.every((option: { votes: number }) => option.votes === 0)).toBe(true)
  expect((await app.inject('/polls/' + poll.id)).json()).toEqual(poll)
})

it.each([
  { question: ' ' },
  { question: 'inválida\u0000' },
  { question: undefined },
  { startDate: undefined },
  { endDate: undefined },
  { startDate: future.endDate },
  { endDate: '2000-01-01T00:00:00Z' },
  { options: ['a', 'b'] },
  { options: ['a', 'b', ' '] },
  { votes: 1 },
  { status: 'STARTED' },
])('rejeita criação inválida %j', async (changes) => {
  expect((await create({ ...future, ...changes })).statusCode).toBe(400)
})

it('desfaz a criação quando uma opção falha no banco', async () => {
  const rejectedOption = await simulateOptionFailure(db)
  const result = await create(makePollInput({ options: ['A', 'B', rejectedOption] }))
  expect(result.statusCode).toBe(500)
  expect(await db.select().from(polls)).toHaveLength(0)
})
