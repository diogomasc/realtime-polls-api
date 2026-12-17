import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'
import { simulateOptionFailure } from '../../tests/simulate-option-failure.ts'

const { app, db } = useTestApi()

function editPoll(id: string, payload: object) {
  return app.inject({ method: 'PATCH', url: '/polls/' + id, payload })
}

it('retorna 404 ao editar enquete inexistente', async () => {
  expect((await editPoll(randomUUID(), { question: 'Outra?' })).statusCode).toBe(404)
})

it('recusa alterações vazias, campos protegidos e dados inconsistentes', async () => {
  const poll = await makePoll(db)
  for (const invalid of [
    {},
    { votes: 2 },
    { status: 'STARTED' },
    { options: ['A'] },
    { endDate: poll.startDate.toISOString() },
  ]) {
    expect((await editPoll(poll.id, invalid)).statusCode).toBe(400)
  }
})

it('normaliza o novo início para UTC', async () => {
  const poll = await makePoll(db)
  const response = await editPoll(poll.id, { startDate: '2099-01-02T03:00:00+03:00' })
  expect(response.json().startDate).toBe('2099-01-02T00:00:00.000Z')
})

it('substitui a pergunta e todas as opções antes do início', async () => {
  const poll = await makePoll(db)
  const options = ['D', 'E', 'F']
  const response = await editPoll(poll.id, { question: 'Outra?', options })
  expect(response.statusCode).toBe(200)
  expect(response.json().question).toBe('Outra?')
  expect(response.json().options).toHaveLength(3)
  expect(response.json().options).toEqual(
    expect.arrayContaining(
      options.map((text) => ({ text, votes: 0, id: expect.any(String) })),
    ),
  )
})

it.each(['FINISHED', 'STARTED'] as const)(
  'bloqueia adiamento de enquete em %s',
  async (status) => {
    const poll = await makePoll(db, status)
    expect(
      (await editPoll(poll.id, { startDate: '2099-01-01T00:00:00Z' })).statusCode,
    ).toBe(409)
  },
)

it('preserva a enquete original quando uma opção falha no banco', async () => {
  const poll = await makePoll(db)
  const url = '/polls/' + poll.id
  const original = (await app.inject(url)).json()
  const rejectedOption = await simulateOptionFailure(db)
  const response = await editPoll(poll.id, {
    question: 'Outra?',
    options: ['A', 'B', rejectedOption],
  })
  expect(response.statusCode).toBe(500)
  expect((await app.inject(url)).json()).toEqual(original)
})
