import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'

const { app, db } = useTestApi()

it('consulta a enquete com os votos de cada opção', async () => {
  const poll = await makePoll(db, 'IN_PROGRESS')
  const response = await app.inject('/polls/' + poll.id)
  expect(response.statusCode).toBe(200)
  expect(response.json()).toMatchObject({
    id: poll.id,
    question: poll.question,
    status: 'IN_PROGRESS',
    options: expect.arrayContaining(poll.options),
  })
})

it('rejeita UUID inválido', async () => {
  expect((await app.inject('/polls/abc')).statusCode).toBe(400)
})

it('retorna 404 ao consultar enquete inexistente', async () => {
  expect((await app.inject('/polls/' + randomUUID())).statusCode).toBe(404)
})
