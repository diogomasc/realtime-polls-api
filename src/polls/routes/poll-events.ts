import { z } from 'zod'
import { pollParams, pollErrors } from '../contracts.ts'
import { currentPoll, votedOption } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const pollEventsRoute: PollRoute = async (app, { db, events }) => {
  app.get(
    '/polls/:id/events',
    {
      schema: {
        tags: ['Tempo real'],
        operationId: 'subscribeToPoll',
        summary: 'Acompanhar o placar via SSE',
        description:
          'Envia poll.updated ao conectar e após alterações confirmadas. A conexão permanece aberta. Para visualizar os eventos em tempo real, use EventSource ou curl -N com a URL desta rota.',
        params: pollParams,
        response: {
          200: z.string().meta({
            description: 'Fluxo de eventos com o placar atual.',
            content: {
              'text/event-stream': {
                schema: {
                  type: 'string',
                  example:
                    'event: poll.updated\ndata: ' +
                    JSON.stringify({
                      pollId: currentPoll.id,
                      totalVotes: votedOption.votes,
                      options: currentPoll.options,
                    }) +
                    '\n\n',
                },
              },
            },
          }),
          ...pollErrors,
        },
      },
    },
    async ({ params }, reply) => {
      await events.subscribe(db, params.id, reply)
    },
  )
}
