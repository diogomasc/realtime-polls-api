import { z } from 'zod'
import { pollParams, pollResponse, pollErrors, editConflict, text } from '../contracts.ts'
import { addOptions } from '../manage.ts'
import { scheduledPoll } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const addOptionsRoute: PollRoute = async (app, { db, events }) => {
  app.post(
    '/polls/:id/options',
    {
      schema: {
        tags: ['Opções'],
        operationId: 'addOptions',
        summary: 'Acrescentar opções',
        description:
          'Adiciona um lote sem remover opções existentes. Disponível apenas em NOT_STARTED.',
        params: pollParams,
        body: z
          .strictObject({ options: z.array(text).min(1) })
          .meta({ example: { options: ['Rust'] } }),
        response: {
          201: pollResponse.meta({
            description: 'Enquete com todas as opções.',
            example: {
              ...scheduledPoll,
              options: [
                ...scheduledPoll.options,
                { id: 'f9383e35-bbea-41d2-a7fb-7e647ad108c0', text: 'Rust', votes: 0 },
              ],
            },
          }),
          ...pollErrors,
          409: editConflict,
        },
      },
    },
    async ({ params, body }, reply) => {
      const poll = await addOptions(db, params.id, body.options)
      events.notify(params.id)
      return reply.code(201).send(poll)
    },
  )
}
