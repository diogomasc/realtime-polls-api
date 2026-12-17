import { onTestFinished } from 'vitest'
import { sql } from 'drizzle-orm'
import type { Database } from '../shared/database/types.ts'

export async function simulateOptionFailure(db: Database) {
  await db.execute(
    sql`alter table options add constraint simulate_failure check (text <> 'X')`,
  )
  onTestFinished(async () => {
    await db.execute(sql`alter table options drop constraint simulate_failure`)
  })
  return 'X'
}
