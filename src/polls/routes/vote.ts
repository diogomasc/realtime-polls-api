import { z } from 'zod'
import { pollParams, identifier, requestErrors, errorExample } from '../contracts.ts'
import { castVote } from '../vote.ts'
import { currentPoll, votedOption } from './examples.ts'
import type { PollRoute } from '../routes.ts'

export const voteRoute: PollRoute = async (app, { db, events }) => {
  app.post(
    '/polls/:id/votes',
    {
      schema: {
        tags: ['Votação'],
        operationId: 'castVote',
        summary: 'Registrar voto',
        description:
          'Use uma opção desta enquete e uma chave nova por intenção. Em caso de timeout, repita a chave original. A votação aceita STARTED e IN_PROGRESS.',
        params: pollParams,
        headers: z.object({
          'idempotency-key': z
            .string()
            .regex(/^[!-~]{1,255}$/)
            .meta({
              description:
                'De 1 a 255 caracteres ASCII visíveis sem espaços. O escopo é a enquete.',
              example: '90bb5979-d390-46b8-ac4e-6414c5e14b25',
            }),
        }),
        body: z
          .strictObject({
            optionId: identifier.describe('UUID de uma opção da enquete.'),
          })
          .meta({ example: { optionId: votedOption.id } }),
        response: {
          200: z
            .object({ pollId: z.uuid(), optionId: z.uuid(), votes: z.int().positive() })
            .meta({
              description: 'Voto confirmado e contador da opção atualizado.',
              example: {
                pollId: currentPoll.id,
                optionId: votedOption.id,
                votes: votedOption.votes,
              },
            }),
          ...requestErrors,
          404: errorExample(
            'Enquete ausente ou opção não vinculada à enquete.',
            'OPTION_NOT_FOUND',
            'Opção não encontrada.',
          ),
          409: errorExample(
            'Voto já processado ou votação fora do período.',
            'IDEMPOTENCY_KEY_ALREADY_PROCESSED',
            'Esta operação já foi processada.',
          ),
          422: errorExample(
            'Chave confirmada com outra opção.',
            'IDEMPOTENCY_KEY_MISMATCH',
            'A chave já foi utilizada com outros dados.',
          ),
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
}
