import { it, expect } from 'vitest'
import { useTestDatabase } from '../../tests/use-test-database.ts'

import { getTableConfig } from 'drizzle-orm/pg-core'
import { polls, options, idempotencyKeys } from './schema.ts'

const db = useTestDatabase()

it('confere as restrições do modelo Drizzle no schema migrado', async () => {
  const { rows } = await db.$client.query(`
 select conname from pg_constraint where connamespace=current_schema()::regnamespace`)
  const names = rows.map((row) => row.conname)
  for (const table of [polls, options, idempotencyKeys]) {
    const config = getTableConfig(table)
    for (const check of config.checks) {
      expect(names).toContain(check.name)
    }
    for (const key of [...config.primaryKeys, ...config.foreignKeys]) {
      expect(names).toContain(key.getName())
    }
  }
})

it('impede opções órfãs e votos negativos e exclui em cascata', async () => {
  const {
    rows: [poll],
  } = await db.$client.query(
    "insert into polls(question,start_date,end_date) values ('Pergunta',now(),now()+interval '1 day') returning id",
  )
  const insert = "insert into options(poll_id,text,votes) values ($1,'A',$2)"
  await expect(db.$client.query(insert, [poll.id, -1])).rejects.toMatchObject({
    code: '23514',
  })
  await db.$client.query(insert, [poll.id, 0])
  await db.$client.query('delete from polls')
  expect((await db.$client.query('select * from options')).rows).toHaveLength(0)
  await expect(db.$client.query(insert, [poll.id, 0])).rejects.toMatchObject({
    code: '23503',
  })
})

it('rejeita datas iguais, pergunta vazia ou nula e chaves repetidas', async () => {
  for (const values of [
    "'A',now(),now()",
    "' ',now(),now()+interval '1 day'",
    "null,now(),now()+interval '1 day'",
  ]) {
    await expect(
      db.$client.query(
        'insert into polls(question,start_date,end_date) values (' + values + ')',
      ),
    ).rejects.toMatchObject({ code: values.startsWith('null') ? '23502' : '23514' })
  }
  const insert =
    "insert into idempotency_keys(scope,key,request_hash) values ('a','k','h')"
  await db.$client.query(insert)
  await expect(db.$client.query(insert)).rejects.toMatchObject({ code: '23505' })
})
