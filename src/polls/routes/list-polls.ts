import { z } from 'zod'
import { pollStatus, pollResponse, requestErrors } from '../contracts.ts'
import { listPolls } from '../queries.ts'
import { currentPoll } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const listPollsRoute: PollRoute = async (app, { db }) => {
  app.get(
    '/polls',
    {
      schema: {
        tags: ['Enquetes'],
        operationId: 'listPolls',
        summary: 'Listar enquetes por estado',
        description:
          'Sem filtro, retorna todas as enquetes. O primeiro voto muda o estado de STARTED para IN_PROGRESS.',
        querystring: z.strictObject({
          status: pollStatus
            .describe('Estado calculado a partir do período e dos votos.')
            .optional(),
        }),
        response: {
          200: z.array(pollResponse).meta({
            description: 'Enquetes encontradas ou lista vazia.',
            example: [currentPoll],
          }),
          ...requestErrors,
        },
      },
    },
    ({ query }) => listPolls(db, query),
  )
}
