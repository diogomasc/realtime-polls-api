import { eq } from 'drizzle-orm'
import { polls, options } from '../shared/database/schema.ts'
import type { PollInput } from './contracts.ts'
import { getPoll, lockPoll } from './queries.ts'
import type { Database, Transaction } from '../shared/database/types.ts'
import { requireEditable, validatePeriod, pollNotFound } from './rules.ts'

async function insertOptions(tx: Transaction, pollId: string, texts: string[]) {
  const batchSize = 1000
  for (let offset = 0; offset < texts.length; offset += batchSize) {
    const batch = texts.slice(offset, offset + batchSize)
    await tx.insert(options).values(batch.map((text) => ({ pollId, text })))
  }
}

export function createPoll(db: Database, input: PollInput) {
  const startDate = new Date(input.startDate)
  const endDate = new Date(input.endDate)
  validatePeriod(startDate, endDate)
  return db.transaction(async (tx) => {
    const [poll] = await tx
      .insert(polls)
      .values({ question: input.question, startDate, endDate })
      .returning()
    await insertOptions(tx, poll.id, input.options)
    return getPoll(tx, poll.id)
  })
}

export function editPoll(db: Database, id: string, changes: Partial<PollInput>) {
  return db.transaction(async (tx) => {
    const poll = await lockPoll(tx, id)
    requireEditable(poll.startDate, poll.now)
    const startDate = changes.startDate ? new Date(changes.startDate) : poll.startDate
    const endDate = changes.endDate ? new Date(changes.endDate) : poll.endDate
    validatePeriod(startDate, endDate)
    await tx
      .update(polls)
      .set({ question: changes.question, startDate, endDate })
      .where(eq(polls.id, id))
    if (changes.options) {
      await tx.delete(options).where(eq(options.pollId, id))
      await insertOptions(tx, id, changes.options)
    }
    return getPoll(tx, id)
  })
}

export function addOptions(db: Database, id: string, texts: string[]) {
  return db.transaction(async (tx) => {
    const poll = await lockPoll(tx, id)
    requireEditable(poll.startDate, poll.now)
    await insertOptions(tx, id, texts)
    return getPoll(tx, id)
  })
}

export async function deletePoll(db: Database, id: string) {
  const [deleted] = await db
    .delete(polls)
    .where(eq(polls.id, id))
    .returning({ id: polls.id })
  if (!deleted) {
    throw pollNotFound()
  }
}
