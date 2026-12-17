import { expect, it } from 'vitest'
import { requireEditable, requireVotingOpen } from './rules.ts'

it('permite edição até um milissegundo antes do início', () => {
  expect(() => requireEditable(new Date(1), new Date(0))).not.toThrow()
  expect(() => requireEditable(new Date(1), new Date(1))).toThrow()
})

it('inclui o início e exclui o término na votação', () => {
  const period = { startDate: new Date(1), endDate: new Date(3) }
  for (const instant of [1, 2]) {
    expect(() => requireVotingOpen({ ...period, now: new Date(instant) })).not.toThrow()
  }
  for (const instant of [0, 3]) {
    expect(() => requireVotingOpen({ ...period, now: new Date(instant) })).toThrow()
  }
})
