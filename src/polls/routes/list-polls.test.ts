import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'

const { app, db } = useTestApi()

it('retorna lista vazia quando não há enquetes', async () => {
  expect((await app.inject('/polls')).json()).toEqual([])
})

it('lista e filtra os quatro estados sem misturar enquetes', async () => {
  const states = ['NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'FINISHED'] as const
  const polls = await Promise.all(states.map((status) => makePoll(db, status)))
  expect((await app.inject('/polls')).json()).toHaveLength(states.length)
  for (const [index, status] of states.entries()) {
    const result = await app.inject('/polls?status=' + status)
    expect(result.json()).toMatchObject([{ status, id: polls[index].id }])
  }
})

it('recusa filtro de estado desconhecido', async () => {
  expect((await app.inject('/polls?status=abc')).statusCode).toBe(400)
})
