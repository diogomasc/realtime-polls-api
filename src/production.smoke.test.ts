import { Client } from 'pg'
import { it, expect } from 'vitest'
import { z } from 'zod'
import { pollResponse } from './polls/contracts.ts'

it('confere saúde, prontidão e placar de controle em modo somente leitura', async () => {
  const baseUrl = z.url({ protocol: /^https?$/ }).parse(process.env.SMOKE_API_URL)
  const pollId = z.uuid().parse(process.env.SMOKE_POLL_ID)
  const connectionString = z
    .url({ protocol: /^postgres(ql)?$/ })
    .parse(process.env.SMOKE_READONLY_URL)
  const signal = AbortSignal.timeout(8000)

  async function get(path: string) {
    const response = await fetch(new URL(path, baseUrl), { signal, redirect: 'error' })
    expect(response.status).toBe(200)
    return response.json()
  }

  expect(await get('/health')).toEqual({ status: 'ok' })
  expect(await get('/ready')).toEqual({ status: 'ready' })
  const poll = pollResponse.parse(await get('/polls/' + pollId))
  expect(poll.id).toBe(pollId)
  expect(poll.status).toBe('FINISHED')
  expect(poll.options.length).toBeGreaterThanOrEqual(3)
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 2000,
    query_timeout: 2500,
  })
  await client.connect()
  try {
    await client.query('begin read only')
    const { rows } = await client.query(
      'select id,text,votes from options where poll_id=$1 order by id',
      [pollId],
    )
    expect(poll.options).toEqual(rows)
    await client.query('rollback')
  } finally {
    await client.end()
  }
})
