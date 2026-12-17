import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'

const { app, db } = useTestApi()

function addOptions(id: string, options: string[]) {
  return app.inject({
    method: 'POST',
    url: '/polls/' + id + '/options',
    payload: { options },
  })
}

it('retorna 404 ao incluir opções em enquete inexistente', async () => {
  expect((await addOptions(randomUUID(), ['A'])).statusCode).toBe(404)
})

it('recusa opção em branco', async () => {
  const poll = await makePoll(db)
  expect((await addOptions(poll.id, [' '])).statusCode).toBe(400)
})

it('acrescenta lotes sucessivos e preserva as opções existentes', async () => {
  const poll = await makePoll(db)
  for (const batch of [['G'], ['H', 'I']]) {
    expect((await addOptions(poll.id, batch)).statusCode).toBe(201)
  }
  const result = (await app.inject('/polls/' + poll.id)).json()
  expect(result.options).toHaveLength(6)
  expect(result.options).toEqual(expect.arrayContaining(poll.options))
})

it.each(['FINISHED', 'STARTED'] as const)(
  'bloqueia novas opções em %s',
  async (status) => {
    const poll = await makePoll(db, status)
    expect((await addOptions(poll.id, ['D'])).statusCode).toBe(409)
  },
)
