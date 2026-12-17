import { z } from 'zod'
import {
  pollParams,
  pollFields,
  pollResponse,
  pollErrors,
  editConflict,
} from '../contracts.ts'
import { editPoll } from '../manage.ts'
import { openPoll } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const editPollRoute: PollRoute = async (app, { db, events }) => {
  app.patch(
    '/polls/:id',
    {
      schema: {
        tags: ['Enquetes'],
        operationId: 'editPoll',
        summary: 'Editar uma enquete antes do início',
        description:
          'Informe pelo menos um campo. Enviar options substitui todas as opções. O exemplo antecipa o início e abre a votação. Adicione novas opções antes desta etapa.',
        params: pollParams,
        body: z
          .strictObject(pollFields)
          .partial()
          .refine((value) => Object.keys(value).length > 0)
          .meta({
            minProperties: 1,
            example: {
              question: openPoll.question,
              startDate: openPoll.startDate,
            },
          }),
        response: {
          200: pollResponse.meta({
            description: 'Enquete atualizada.',
            example: openPoll,
          }),
          ...pollErrors,
          409: editConflict,
        },
      },
    },
    async ({ params, body }) => {
      const poll = await editPoll(db, params.id, body)
      events.notify(params.id)
      return poll
    },
  )
}
