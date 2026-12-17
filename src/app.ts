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
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'API de Enquetes',
        version: '0.1.0',
        description:
          'Crie uma enquete, copie o id retornado e adicione opções. Execute o PATCH de exemplo para abrir a votação. Em seguida, use um dos IDs de opção retornados para votar. Os exemplos de UUID são ilustrativos.',
      },
      tags: [
        {
          name: 'Enquetes',
          description: 'Criação, consulta e ciclo de vida das enquetes.',
        },
        { name: 'Opções', description: 'Inclusão de alternativas antes da abertura.' },
        { name: 'Votação', description: 'Votos com idempotência por enquete.' },
        { name: 'Tempo real', description: 'Placar por Server-Sent Events.' },
        { name: 'Saúde', description: 'Disponibilidade da API e do PostgreSQL.' },
      ],
    },
    transform: jsonSchemaTransform,
  })
  await app.register(swaggerUi, {
    routePrefix: '/docs',
    theme: { title: 'API de Enquetes | Swagger UI' },
    uiConfig: {
      deepLinking: true,
      filter: true,
      docExpansion: 'list',
      displayRequestDuration: true,
    },
  })

  registerPollRoutes(app, db)
  const api = app.withTypeProvider<ZodTypeProvider>()
  api.get(
    '/health',
    {
      schema: {
        tags: ['Saúde'],
        operationId: 'checkHealth',
        summary: 'Verificar disponibilidade da API',
        response: {
          200: z.object({ status: z.literal('ok') }).describe('Servidor disponível.'),
        },
      },
    },
    async () => ({ status: 'ok' as const }),
  )

  api.get(
    '/ready',
    {
      schema: {
        tags: ['Saúde'],
        operationId: 'checkReadiness',
        summary: 'Verificar a conexão com o PostgreSQL',
        response: {
          200: z.object({ status: z.literal('ready') }).describe('Banco acessível.'),
          503: z
            .object({ status: z.literal('unavailable') })
            .describe('Banco indisponível.'),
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
