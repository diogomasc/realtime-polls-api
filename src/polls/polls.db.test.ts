import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { useTestApi } from './api.test-helper.ts'
import { polls, options } from '../shared/database/schema.ts'

const { app, db } = useTestApi()
const future = {
  question: 'Cor?',
  startDate: '2099-01-01T00:00:00Z',
  endDate: '2099-02-01T00:00:00Z',
  options: ['A', 'B', 'C'],
}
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

it('lista e filtra os quatro estados sem misturar votos', async () => {
  expect((await app.inject('/polls')).json()).toEqual([])
  const past = new Date(0),
    later = new Date(future.endDate)
  for (const status of ['NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'FINISHED']) {
    const [poll] = await db
      .insert(polls)
      .values({
        question: status,
        startDate: status === 'NOT_STARTED' ? new Date(future.startDate) : past,
        endDate: status === 'FINISHED' ? new Date(1) : later,
      })
      .returning()
    await db
      .insert(options)
      .values({ pollId: poll.id, text: 'A', votes: status === 'IN_PROGRESS' ? 1 : 0 })
  }
  expect((await app.inject('/polls')).json()).toHaveLength(4)
  for (const status of ['NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'FINISHED']) {
    expect((await app.inject('/polls?status=' + status)).json()).toMatchObject([
      { status, question: status },
    ])
  }
})

it('valida identificadores, filtros e recursos ausentes', async () => {
  expect((await app.inject('/polls/abc')).statusCode).toBe(400)
  expect((await app.inject('/polls?status=abc')).statusCode).toBe(400)
  const url = '/polls/' + randomUUID()
  expect((await app.inject(url)).statusCode).toBe(404)
  expect(
    (await app.inject({ method: 'PATCH', url, payload: { question: 'A' } })).statusCode,
  ).toBe(404)
  expect(
    (
      await app.inject({
        method: 'POST',
        url: url + '/options',
        payload: { options: ['A'] },
      })
    ).statusCode,
  ).toBe(404)
})

it('substitui opções, acrescenta lotes e exclui somente a enquete indicada', async () => {
  const first = (await create(future)).json()
  const second = (await create(future)).json()
  const url = '/polls/' + first.id
  const patch = (payload: object) => app.inject({ method: 'PATCH', url, payload })
  for (const invalid of [
    {},
    { votes: 2 },
    { status: 'STARTED' },
    { options: ['A'] },
    { endDate: future.startDate },
  ]) {
    expect((await patch(invalid)).statusCode).toBe(400)
  }
  const rescheduled = await patch({ startDate: '2099-01-02T03:00:00+03:00' })
  expect(rescheduled.json().startDate).toBe('2099-01-02T00:00:00.000Z')
  expect(
    (
      await app.inject({
        method: 'POST',
        url: url + '/options',
        payload: { options: [' '] },
      })
    ).statusCode,
  ).toBe(400)
  const updated = await patch({ question: 'Outra?', options: ['D', 'E', 'F'] })
  expect(updated.json()).toMatchObject({
    question: 'Outra?',
    options: expect.arrayContaining([{ text: 'D', votes: 0, id: expect.any(String) }]),
  })
  for (const batch of [['G'], ['H', 'I']]) {
    expect(
      (
        await app.inject({
          method: 'POST',
          url: url + '/options',
          payload: { options: batch },
        })
      ).statusCode,
    ).toBe(201)
  }
  expect((await app.inject(url)).json().options).toHaveLength(6)
  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(204)
  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(404)
  expect((await app.inject('/polls/' + second.id)).json()).toEqual(second)
})

it.each(['2001', '2099'])(
  'bloqueia edições após o início com fim em %s',
  async (year) => {
    const poll = (
      await create({
        ...future,
        startDate: '2000-01-01T00:00:00Z',
        endDate: year + '-02-01T00:00:00Z',
      })
    ).json()
    const url = '/polls/' + poll.id
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url,
          payload: { startDate: future.startDate },
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (
        await app.inject({
          method: 'POST',
          url: url + '/options',
          payload: { options: ['D'] },
        })
      ).statusCode,
    ).toBe(409)
  },
)

it('desfaz criação e substituição quando uma opção falha no banco', async ({
  onTestFinished,
}) => {
  const poll = (await create(future)).json()
  await db.$client.query(
    "alter table options add constraint simulate_failure check (text <> 'X')",
  )
  onTestFinished(async () => {
    await db.$client.query('alter table options drop constraint simulate_failure')
  })
  const invalid = { ...future, question: 'Outra?', options: ['A', 'B', 'X'] }
  expect((await create(invalid)).statusCode).toBe(500)
  expect(
    (await app.inject({ method: 'PATCH', url: '/polls/' + poll.id, payload: invalid }))
      .statusCode,
  ).toBe(500)
  expect((await app.inject('/polls')).json()).toEqual([poll])
})
