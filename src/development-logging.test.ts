import Fastify from 'fastify'
import { expect, it } from 'vitest'
import { developmentLogging } from './development-logging.ts'

it('registra uma linha por resposta sem expor parâmetros da URL', async ({
  onTestFinished,
}) => {
  const logs: string[] = []
  const app = Fastify({
    logController: developmentLogging.logController,
    logger: {
      stream: {
        write(line: string) {
          logs.push(line)
        },
      },
    },
  })
  onTestFinished(async () => {
    await app.close()
  })
  app.get('/ok', async () => ({}))
  app.get('/falha', async (_, reply) => reply.code(503).send({}))
  for (const url of ['/ok', '/ausente', '/falha']) {
    await app.inject(url + '?token=privado')
  }
  expect(logs.map((line) => JSON.parse(line).level)).toEqual([30, 40, 50])
  expect(logs.join('')).not.toContain('privado')
})
