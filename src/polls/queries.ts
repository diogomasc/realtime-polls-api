import { eq, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { polls, options } from '../shared/database/schema.ts'
import type { Poll } from './contracts.ts'
import { pollNotFound } from './rules.ts'

export type Database = NodePgDatabase
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

export async function listPolls(
  db: Database,
  filter: { id?: string; status?: Poll['status'] } = {},
) {
  const status = sql<Poll['status']>`case
 when statement_timestamp() < ${polls.startDate} then 'NOT_STARTED'
 when statement_timestamp() >= ${polls.endDate} then 'FINISHED'
 when max(${options.votes}) > 0 then 'IN_PROGRESS'
 else 'STARTED' end`
  const results = await db
    .select({
      id: polls.id,
      question: polls.question,
      startDate: polls.startDate,
      endDate: polls.endDate,
      status,
      options: sql<
        Poll['options']
      >`json_agg(json_build_object('id',${options.id},'text',${options.text},'votes',${options.votes}) order by ${options.id})`,
    })
    .from(polls)
    .innerJoin(options, eq(options.pollId, polls.id))
    .where(filter.id ? eq(polls.id, filter.id) : undefined)
    .groupBy(polls.id)
    .having(filter.status ? eq(status, filter.status) : undefined)
    .orderBy(polls.id)
  return results.map((row) => ({
    ...row,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
  }))
}
export async function getPoll(db: Database, id: string) {
  const [poll] = await listPolls(db, { id })
  if (!poll) {
    throw pollNotFound()
  }
  return poll
}
export async function lockPoll(tx: Transaction, id: string) {
  const [poll] = await tx.select().from(polls).where(eq(polls.id, id)).for('update')
  if (!poll) {
    throw pollNotFound()
  }
  const [{ now }] = await tx
    .select({ now: sql`clock_timestamp()`.mapWith(polls.startDate) })
    .from(polls)
    .where(eq(polls.id, id))
  return { ...poll, now }
}
