import { expect, it } from 'vitest'
import { readEnv } from './env.ts'

const dev = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://user@localhost:5433/enquete_api',
}
const testUrl = 'postgresql://enquete_test:test_local@127.0.0.1:5434/enquete_api_test'

it('usa porta padrão e aceita uma porta configurada', () => {
  expect(readEnv(dev).PORT).toBe(3333)
  expect(readEnv({ ...dev, PORT: '4000' }).PORT).toBe(4000)
})

it.each(['0', '65536', 'abc', '1.2'])('recusa porta %s', (PORT) => {
  expect(() => readEnv({ ...dev, PORT })).toThrow()
})

it.each(['', 'https://example.org', 'postgres://localhost', 'invalid'])(
  'recusa URL de banco inválida %s',
  (DATABASE_URL) => {
    expect(() => readEnv({ ...dev, DATABASE_URL })).toThrow()
  },
)

it('ignora a URL de desenvolvimento em modo de teste', () => {
  expect(
    readEnv({ ...dev, NODE_ENV: 'test', TEST_DATABASE_URL: testUrl }).DATABASE_URL,
  ).toBe(testUrl)
})

it.each([
  undefined,
  dev.DATABASE_URL,
  testUrl.replace('5434', '5433'),
  testUrl.replace('_api_test', '_api'),
  testUrl + '?host=outro',
  testUrl.replace('127.0.0.1', 'example.org'),
])('bloqueia destino de teste ausente ou indevido %#', (TEST_DATABASE_URL) => {
  expect(() => readEnv({ ...dev, NODE_ENV: 'test', TEST_DATABASE_URL })).toThrow()
})

it('exige ambiente conhecido', () => {
  expect(() => readEnv({ ...dev, NODE_ENV: 'staging' })).toThrow()
})
