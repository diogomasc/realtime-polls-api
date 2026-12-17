import { it, expect } from 'vitest'
import { readEnv } from './env.ts'
import { createServer } from './create-server.ts'

it('inicia a API em porta livre, verifica o PostgreSQL e encerra conexões', async () => {
  const env = readEnv(process.env)
  if (env.NODE_ENV !== 'test') {
    throw new Error('Exige ambiente de testes')
  }
  const app = await createServer(env)
  try {
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    const response = await fetch(url + '/ready')
    expect(await response.json()).toEqual({ status: 'ready' })
  } finally {
    await app.close()
  }
  expect(app.server.listening).toBe(false)
})
