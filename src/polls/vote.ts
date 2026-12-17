import { and, eq, sql } from 'drizzle-orm'
import { options } from '../shared/database/schema.ts'
import type { Database } from '../shared/database/types.ts'
import { reserveKey } from '../shared/idempotency/reserve-key.ts'
import { lockPoll } from './queries.ts'
import { PollError, requireVotingOpen } from './rules.ts'

export function castVote(db: Database, pollId: string, optionId: string, key: string) {
  return db.transaction(async (tx) => {
    const reservation = await reserveKey(
      tx,
      'polls:vote:' + pollId,
      key,
      JSON.stringify({ optionId }),
    )
    if (reservation === 'duplicate') {
      throw new PollError(
        'IDEMPOTENCY_KEY_ALREADY_PROCESSED',
        'Esta operação já foi processada.',
      )
    }
    if (reservation === 'mismatch') {
      throw new PollError(
        'IDEMPOTENCY_KEY_MISMATCH',
        'A chave já foi utilizada com outros dados.',
      )
    }
    requireVotingOpen(await lockPoll(tx, pollId))
    const [updated] = await tx
      .update(options)
      .set({ votes: sql`${options.votes} + 1` })
      .where(and(eq(options.id, optionId), eq(options.pollId, pollId)))
      .returning({ votes: options.votes })
    if (!updated) {
      throw new PollError('OPTION_NOT_FOUND', 'Opção não encontrada.')
    }
    return { pollId, optionId, votes: updated.votes }
  })
}
