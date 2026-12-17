import { pollParams, pollResponse, pollErrors } from '../contracts.ts'
import { getPoll } from '../queries.ts'
import { currentPoll } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const getPollRoute: PollRoute = async (app, { db }) => {
  app.get(
    '/polls/:id',
    {
      schema: {
        tags: ['Enquetes'],
        operationId: 'getPoll',
        summary: 'Consultar enquete e placar',
        description: 'Use o id de uma das opções retornadas como optionId ao votar.',
        params: pollParams,
        response: {
          200: pollResponse.meta({
            description: 'Enquete com o estado atual e votos por opção.',
            example: currentPoll,
          }),
          ...pollErrors,
        },
      },
    },
    ({ params }) => getPoll(db, params.id),
  )
}
