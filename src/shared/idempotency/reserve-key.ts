import { createHash } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { idempotencyKeys } from '../database/schema.ts'
import type { Transaction } from '../database/types.ts'

export async function reserveKey(
  tx: Transaction,
  scope: string,
  key: string,
  normalizedPayload: string,
) {
  const requestHash = createHash('sha256').update(normalizedPayload).digest('hex')
  const [reservation] = await tx
    .insert(idempotencyKeys)
    .values({ scope, key, requestHash })
    .onConflictDoNothing()
    .returning({ key: idempotencyKeys.key })
  if (reservation) {
    return 'reserved'
  }
  const [existing] = await tx
    .select({ hash: idempotencyKeys.requestHash })
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
  return existing.hash === requestHash ? 'duplicate' : 'mismatch'
}
