import type { Poll } from '../contracts.ts'

export const scheduledPoll: Poll = {
  id: '28f73e2a-db4c-48d7-a4fd-66c60cd4516d',
  question: 'Qual linguagem você usa mais?',
  status: 'NOT_STARTED',
  startDate: '2098-01-01T00:00:00.000Z',
  endDate: '2099-01-01T00:00:00.000Z',
  options: [
    { id: 'd097e1ee-254d-4191-9c91-297cd99b22af', text: 'TypeScript', votes: 0 },
    { id: 'da246e81-055c-47ad-8439-15a186aafdf9', text: 'Go', votes: 0 },
    { id: 'efdae608-d7a7-4e70-b007-04935088376b', text: 'Python', votes: 0 },
  ],
}

export const openPoll: Poll = {
  ...scheduledPoll,
  question: 'Qual linguagem você mais usa no trabalho?',
  status: 'STARTED',
  startDate: '2020-01-01T00:00:00.000Z',
}

export const votedOption = { ...openPoll.options[0], votes: 1 }

export const currentPoll: Poll = {
  ...openPoll,
  status: 'IN_PROGRESS',
  options: [votedOption, ...openPoll.options.slice(1)],
}
