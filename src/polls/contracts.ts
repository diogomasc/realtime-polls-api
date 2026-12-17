import { z } from 'zod'

export const pollStatus = z.enum(['NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'FINISHED'])

export const identifier = z.uuid().toLowerCase()

export const pollParams = z.object({ id: identifier })
const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0'))
const instant = z.iso.datetime({ offset: true })

export const createPollBody = z.strictObject({
  question: text,
  startDate: instant,
  endDate: instant,
  options: z.array(text).min(3),
})

export const editPollBody = createPollBody
  .partial()
  .refine((value) => Object.keys(value).length > 0)

export const additionalOptions = z.strictObject({ options: z.array(text).min(1) })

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

export type PollInput = z.infer<typeof createPollBody>

export type Poll = z.infer<typeof pollResponse>

export const errorResponse = z.object({ code: z.string(), message: z.string() })

export const errors = {
  400: errorResponse,
  404: errorResponse,
  409: errorResponse,
  500: errorResponse,
}
