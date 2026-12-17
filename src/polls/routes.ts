import type { FastifyInstance } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import type { Database } from '../shared/database/types.ts'
import { PollEvents } from './events.ts'
import { PollError } from './rules.ts'
import { createPollRoute } from './routes/create-poll.ts'
import { listPollsRoute } from './routes/list-polls.ts'
import { getPollRoute } from './routes/get-poll.ts'
import { editPollRoute } from './routes/edit-poll.ts'
import { deletePollRoute } from './routes/delete-poll.ts'
import { addOptionsRoute } from './routes/add-options.ts'
import { voteRoute } from './routes/vote.ts'
import { pollEventsRoute } from './routes/poll-events.ts'

export type PollRoute = FastifyPluginAsyncZod<{ db: Database; events: PollEvents }>

const errorStatus: Record<string, number> = {
  POLL_NOT_FOUND: 404,
  OPTION_NOT_FOUND: 404,
  INVALID_POLL_PERIOD: 400,
  IDEMPOTENCY_KEY_MISMATCH: 422,
}

function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof PollError) {
      const status = errorStatus[error.code] ?? 409
      return reply.code(status).send({ code: error.code, message: error.message })
    }
    if (
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode < 500
    ) {
      return reply
        .code(error.statusCode)
        .send({ code: 'INVALID_REQUEST', message: 'Verifique os dados da requisição.' })
    }
    request.log.error({ err: error }, 'Falha interna')
    return reply.code(500).send({ code: 'INTERNAL_ERROR', message: 'Erro interno.' })
  })
}

export function registerPollRoutes(app: FastifyInstance, db: Database) {
  registerErrorHandler(app)
  const events = new PollEvents()
  app.addHook('preClose', async () => events.close())
  const dependencies = { db, events }
  app.register(createPollRoute, dependencies)
  app.register(listPollsRoute, dependencies)
  app.register(getPollRoute, dependencies)
  app.register(editPollRoute, dependencies)
  app.register(deletePollRoute, dependencies)
  app.register(addOptionsRoute, dependencies)
  app.register(voteRoute, dependencies)
  app.register(pollEventsRoute, dependencies)
}
