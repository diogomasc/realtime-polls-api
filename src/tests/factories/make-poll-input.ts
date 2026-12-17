import type { PollInput } from '../../polls/contracts.ts'

export function makePollInput(overrides: Partial<PollInput> = {}): PollInput {
  return {
    question: 'Qual cor você prefere?',
    startDate: '2099-01-01T00:00:00.000Z',
    endDate: '2099-02-01T00:00:00.000Z',
    options: ['Azul', 'Verde', 'Roxo'],
    ...overrides,
  }
}
