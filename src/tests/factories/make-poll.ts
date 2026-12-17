import type { Poll } from '../../polls/contracts.ts'
import { polls, options } from '../../shared/database/schema.ts'
import type { Database } from '../../shared/database/types.ts'
import { makePollInput } from './make-poll-input.ts'

export async function makePoll(db: Database, status: Poll['status'] = 'NOT_STARTED') {
  const input = makePollInput()
  const [poll] = await db
    .insert(polls)
    .values({
      question: input.question,
      startDate: status === 'NOT_STARTED' ? new Date(input.startDate) : new Date(0),
      endDate: status === 'FINISHED' ? new Date(1) : new Date(input.endDate),
    })
    .returning()
  const choices = await db
    .insert(options)
    .values(
      input.options.map((text, index) => ({
        pollId: poll.id,
        text,
        votes: status === 'IN_PROGRESS' && index === 0 ? 1 : 0,
      })),
    )
    .returning({ id: options.id, text: options.text, votes: options.votes })
  return { ...poll, options: choices }
}
