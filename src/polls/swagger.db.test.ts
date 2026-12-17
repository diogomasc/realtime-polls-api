import { expect, it } from 'vitest'
import { useTestApi } from './api.test-helper.ts'

const { app } = useTestApi()

it('executa os exemplos do Swagger da criação ao voto e distingue os conflitos', async () => {
  const { paths } = (await app.inject('/docs/json')).json()
  const example = (path: string, method: string) =>
    paths[path][method].requestBody.content['application/json'].schema.example
  const creation = example('/polls', 'post')
  expect(creation).toHaveProperty('options')
  const created = await app.inject({ method: 'POST', url: '/polls', payload: creation })
  expect(created.statusCode).toBe(201)
  const url = '/polls/' + created.json().id
  const batch = example('/polls/{id}/options', 'post')
  const added = await app.inject({
    method: 'POST',
    url: url + '/options',
    payload: batch,
  })
  expect(added.statusCode).toBe(201)
  const changes = example('/polls/{id}', 'patch')
  const opened = await app.inject({ method: 'PATCH', url, payload: changes })
  expect(opened.json().status).toBe('STARTED')
  const votePath = '/polls/{id}/votes'
  const voteExample = example(votePath, 'post')
  expect(voteExample).toEqual({ optionId: expect.any(String) })
  const header = paths[votePath].post.parameters.find(
    (parameter: { in: string }) => parameter.in === 'header',
  )
  const key = header.schema.example
  expect(key).toEqual(expect.any(String))
  const vote = (optionId: string) =>
    app.inject({
      method: 'POST',
      url: url + '/votes',
      headers: { 'idempotency-key': key },
      payload: { ...voteExample, optionId },
    })
  const [first, second] = opened.json().options
  expect((await vote(first.id)).statusCode).toBe(200)
  expect((await vote(first.id)).statusCode).toBe(409)
  expect((await vote(second.id)).statusCode).toBe(422)
})
