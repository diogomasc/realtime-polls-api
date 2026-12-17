import { z } from 'zod'

const postgres = z.url({ protocol: /^postgres(ql)?$/ }).refine((value) => {
  const url = new URL(value)
  return Boolean(url.hostname && url.pathname.length > 1)
}, 'Informe o host e o banco PostgreSQL')

const testDatabase = postgres.refine((value) => {
  const url = new URL(value)
  return (
    url.hostname === '127.0.0.1' &&
    url.port === '5434' &&
    url.pathname === '/enquete_api_test' &&
    url.username === 'enquete_test' &&
    !url.search &&
    !url.hash
  )
}, 'Use o banco de testes isolado do Compose')

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
})

export function readEnv(source: NodeJS.ProcessEnv) {
  const env = schema.parse(source)
  const test = env.NODE_ENV === 'test'
  const name = test ? 'TEST_DATABASE_URL' : 'DATABASE_URL'
  const result = (test ? testDatabase : postgres).safeParse(source[name])
  if (!result.success) {
    throw new Error(`Configuração inválida em ${name}`)
  }
  return { ...env, DATABASE_URL: result.data }
}
