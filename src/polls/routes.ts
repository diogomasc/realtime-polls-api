import { PollEvents } from './events.ts'
import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'
import {
  pollParams,
  identifier,
  errorResponse,
  pollStatus,
  pollResponse,
  createPollBody,
  editPollBody,
  additionalOptions,
  errors,
} from './contracts.ts'
import { createPoll, editPoll, addOptions, deletePoll } from './manage.ts'
import { listPolls, getPoll } from './queries.ts'
import type { Database } from '../shared/database/types.ts'
import { castVote } from './vote.ts'
import { PollError } from './rules.ts'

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
  const api = app.withTypeProvider<ZodTypeProvider>()
  const events = new PollEvents()
  api.addHook('preClose', async () => events.close())
  api.get(
    '/polls/:id/events',
    {
      schema: {
        summary: 'Acompanhar placar via SSE',
        produces: ['text/event-stream'],
        params: pollParams,
        response: { 200: z.string().describe('Fluxo SSE poll.updated'), ...errors },
      },
    },
    async ({ params }, reply) => {
      await events.subscribe(db, params.id, reply)
    },
  )
  const detail = { params: pollParams, response: { 200: pollResponse, ...errors } }
  api.post(
    '/polls',
    {
      schema: {
        summary: 'Criar enquete',
        body: createPollBody,
        response: { 201: pollResponse, ...errors },
      },
    },
    async ({ body }, reply) => reply.code(201).send(await createPoll(db, body)),
  )
  api.get(
    '/polls',
    {
      schema: {
        summary: 'Listar enquetes',
        querystring: z.strictObject({ status: pollStatus.optional() }),
        response: { 200: z.array(pollResponse), ...errors },
      },
    },
    ({ query }) => listPolls(db, query),
  )
  api.get(
    '/polls/:id',
    { schema: { ...detail, summary: 'Consultar enquete' } },
    ({ params }) => getPoll(db, params.id),
  )
  api.patch(
    '/polls/:id',
    { schema: { ...detail, summary: 'Editar antes do início', body: editPollBody } },
    async ({ params, body }) => {
      const poll = await editPoll(db, params.id, body)
      events.notify(params.id)
      return poll
    },
  )
  api.post(
    '/polls/:id/options',
    {
      schema: {
        summary: 'Adicionar opções',
        params: pollParams,
        body: additionalOptions,
        response: { 201: pollResponse, ...errors },
      },
    },
    async ({ params, body }, reply) => {
      const poll = await addOptions(db, params.id, body.options)
      events.notify(params.id)
      return reply.code(201).send(poll)
    },
  )
  api.post(
    '/polls/:id/votes',
    {
      schema: {
        summary: 'Votar uma vez por chave e enquete',
        params: pollParams,
        headers: z.object({ 'idempotency-key': z.string().regex(/^[!-~]{1,255}$/) }),
        body: z.strictObject({ optionId: identifier }),
        response: {
          200: z.object({
            pollId: z.uuid(),
            optionId: z.uuid(),
            votes: z.int().positive(),
          }),
          ...errors,
          422: errorResponse,
        },
      },
    },
    async ({ params, body, headers }) => {
      const result = await castVote(
        db,
        params.id,
        body.optionId,
        headers['idempotency-key'],
      )
      events.notify(params.id)
      return result
    },
  )
  api.delete(
    '/polls/:id',
    {
      schema: {
        summary: 'Excluir enquete',
        params: pollParams,
        response: { 204: z.null(), ...errors },
      },
    },
    async ({ params }, reply) => {
      await deletePoll(db, params.id)
      events.notify(params.id)
      return reply.code(204).send(null)
    },
  )
}
