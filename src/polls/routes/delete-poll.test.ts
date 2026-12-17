import { expect, it } from 'vitest'
import { useTestApi } from '../../tests/use-test-api.ts'
import { makePoll } from '../../tests/factories/make-poll.ts'

const { app, db } = useTestApi()

it('exclui apenas a enquete indicada e recusa a exclusão repetida', async () => {
  const first = await makePoll(db)
  const second = await makePoll(db)
  const url = '/polls/' + first.id
  const otherUrl = '/polls/' + second.id
  const original = (await app.inject(otherUrl)).json()
  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(204)
  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(404)
  expect((await app.inject(otherUrl)).json()).toEqual(original)
})
