export function requireVotingOpen({
  startDate,
  endDate,
  now,
}: {
  startDate: Date
  endDate: Date
  now: Date
}) {
  if (now < startDate) {
    throw new PollError('POLL_NOT_STARTED', 'A enquete ainda não iniciou.')
  }
  if (now >= endDate) {
    throw new PollError('POLL_FINISHED', 'A enquete já terminou.')
  }
}

export class PollError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export function pollNotFound() {
  return new PollError('POLL_NOT_FOUND', 'Enquete não encontrada.')
}

export function validatePeriod(startDate: Date, endDate: Date) {
  if (!(startDate < endDate)) {
    throw new PollError('INVALID_POLL_PERIOD', 'O término deve ocorrer após o início.')
  }
}

export function requireEditable(startDate: Date, now: Date) {
  if (now >= startDate) {
    throw new PollError('POLL_ALREADY_STARTED', 'A enquete já iniciou.')
  }
}
