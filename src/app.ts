import type { FastifyInstance } from 'fastify'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import {
  jsonSchemaTransform,
  validatorCompiler,
  serializerCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { z } from 'zod'

import { registerPollRoutes } from './polls/routes.ts'
import type { Database } from './shared/database/types.ts'

type Dependencies = { db: Database; checkDatabase: () => Promise<void> }

export async function registerApp(
  app: FastifyInstance,
  { db, checkDatabase }: Dependencies,
) {
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  await app.register(swagger, {
    openapi: { info: { title: 'Enquete API', version: '0.1.0' } },
    transform: jsonSchemaTransform,
  })
  await app.register(swaggerUi, { routePrefix: '/docs' })

  registerPollRoutes(app, db)
  const api = app.withTypeProvider<ZodTypeProvider>()
  api.get(
    '/health',
    {
      schema: {
        summary: 'Verifica se a API responde',
        response: { 200: z.object({ status: z.literal('ok') }) },
      },
    },
    async () => ({ status: 'ok' as const }),
  )

  api.get(
    '/ready',
    {
      schema: {
        summary: 'Verifica a conexão com o PostgreSQL',
        response: {
          200: z.object({ status: z.literal('ready') }),
          503: z.object({ status: z.literal('unavailable') }),
        },
      },
    },
    async (request, reply) => {
      try {
        await checkDatabase()
        return reply.code(200).send({ status: 'ready' })
      } catch {
        request.log.warn('PostgreSQL indisponível')
        return reply.code(503).send({ status: 'unavailable' })
      }
    },
  )
}
