import { z } from 'zod'
import { pollParams, pollErrors } from '../contracts.ts'
import { deletePoll } from '../manage.ts'
import type { PollRoute } from '../routes.ts'

export const deletePollRoute: PollRoute = async (app, { db, events }) => {
  app.delete(
    '/polls/:id',
    {
      schema: {
        tags: ['Enquetes'],
        operationId: 'deletePoll',
        summary: 'Excluir enquete',
        description:
          'Exclui a enquete e suas opções em qualquer estado e encerra o canal de eventos.',
        params: pollParams,
        response: {
          204: z.null().describe('Enquete excluída. Sem corpo de resposta.'),
          ...pollErrors,
        },
      },
    },
    async ({ params }, reply) => {
      await deletePoll(db, params.id)
      events.notify(params.id)
      return reply.code(204).send(null)
    },
  )
}
