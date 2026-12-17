import { z } from 'zod'
import { pollFields, pollResponse, requestErrors } from '../contracts.ts'
import { createPoll } from '../manage.ts'
import { scheduledPoll } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const createPollRoute: PollRoute = async (app, { db }) => {
  app.post(
    '/polls',
    {
      schema: {
        tags: ['Enquetes'],
        operationId: 'createPoll',
        summary: 'Criar enquete',
        description:
          'A pergunta e as opções são gravadas juntas. O exemplo cria uma enquete futura para permitir edição. Copie o id da resposta para as próximas operações.',
        body: z.strictObject(pollFields).meta({
          example: {
            question: scheduledPoll.question,
            startDate: scheduledPoll.startDate,
            endDate: scheduledPoll.endDate,
            options: scheduledPoll.options.map((option) => option.text),
          },
        }),
        response: {
          201: pollResponse.meta({
            description: 'Enquete criada com os contadores zerados.',
            example: scheduledPoll,
          }),
          ...requestErrors,
        },
      },
    },
    async ({ body }, reply) => reply.code(201).send(await createPoll(db, body)),
  )
}
