import { EventEmitter } from 'node:events'
import type { FastifyReply } from 'fastify'
import type { Poll } from './contracts.ts'
import type { Database } from '../shared/database/types.ts'
import { listPolls } from './queries.ts'
import { pollNotFound } from './rules.ts'

function scoreboard(poll: Poll) {
  const totalVotes = poll.options.reduce((total, option) => total + option.votes, 0)
  const data = { pollId: poll.id, totalVotes, options: poll.options }
  return 'event: poll.updated\ndata: ' + JSON.stringify(data) + '\n\n'
}

function openStream(reply: FastifyReply) {
  reply.hijack()
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'X-Accel-Buffering': 'no',
  })
}

export class PollEvents {
  private readonly channels = new EventEmitter().setMaxListeners(0)

  notify(pollId: string) {
    this.channels.emit(pollId)
  }

  close() {
    this.channels.emit('shutdown')
  }

  async subscribe(db: Database, pollId: string, reply: FastifyReply) {
    const stream = reply.raw
    let previous = ''
    let reading = false
    let pending = false

    // Agrupa avisos durante uma leitura ou enquanto o cliente está sem espaço no buffer.
    const refresh = () => {
      pending = true
      if (!reading && !stream.writableNeedDrain) {
        void flush().catch((error) => {
          reply.log.error({ err: error }, 'Falha ao atualizar o placar')
          stream.destroy()
        })
      }
    }

    async function flush() {
      reading = true
      do {
        pending = false
        const [poll] = await listPolls(db, { id: pollId })
        if (stream.destroyed || stream.writableEnded) {
          return
        }
        if (!poll) {
          if (!stream.headersSent) {
            throw pollNotFound()
          }
          stream.end()
          return
        }
        if (!stream.headersSent) {
          openStream(reply)
        }
        const frame = scoreboard(poll)
        if (frame !== previous) {
          previous = frame
          stream.write(frame)
        }
      } while (pending && !stream.writableNeedDrain)
      reading = false
    }

    const finish = () => stream.end()
    const cleanup = () => {
      this.channels.off(pollId, refresh)
      this.channels.off('shutdown', finish)
      stream.off('drain', refresh)
    }
    this.channels.on(pollId, refresh)
    this.channels.on('shutdown', finish)
    stream.on('drain', refresh)
    stream.once('close', cleanup)
    try {
      await flush()
    } catch (error) {
      cleanup()
      throw error
    }
  }
}
