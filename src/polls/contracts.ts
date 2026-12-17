import { z } from 'zod'

export const pollStatus = z.enum(['NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'FINISHED'])

export const identifier = z.uuid().toLowerCase()

export const pollParams = z.object({
  id: identifier.meta({
    description: 'UUID retornado ao criar a enquete.',
    example: '28f73e2a-db4c-48d7-a4fd-66c60cd4516d',
  }),
})

export const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0'))

const instant = z.iso.datetime({ offset: true })

export const pollFields = {
  question: text.describe('Pergunta da enquete.'),
  startDate: instant.describe('Início inclusivo em ISO 8601 com fuso.'),
  endDate: instant.describe('Término exclusivo, posterior ao início.'),
  options: z.array(text).min(3).describe('Ao menos três opções com texto não vazio.'),
}

export type PollInput = z.infer<z.ZodObject<typeof pollFields>>

export const pollResponse = z.object({
  id: z.uuid(),
  question: z.string(),
  status: pollStatus,
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
  options: z.array(
    z.object({ id: z.uuid(), text: z.string(), votes: z.int().nonnegative() }),
  ),
})

export type Poll = z.infer<typeof pollResponse>

const errorResponse = z.object({ code: z.string(), message: z.string() })

export function errorExample(description: string, code: string, message: string) {
  return errorResponse.meta({ description, example: { code, message } })
}

export const requestErrors = {
  400: errorExample(
    'Dados inválidos.',
    'INVALID_REQUEST',
    'Verifique os dados da requisição.',
  ),
  500: errorExample('Falha interna.', 'INTERNAL_ERROR', 'Erro interno.'),
}

export const pollErrors = {
  ...requestErrors,
  404: errorExample('Enquete inexistente.', 'POLL_NOT_FOUND', 'Enquete não encontrada.'),
}

export const editConflict = errorExample(
  'A edição só é permitida antes do início.',
  'POLL_ALREADY_STARTED',
  'A enquete já iniciou.',
)
