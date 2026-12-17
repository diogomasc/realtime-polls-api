import { LogController, type FastifyReply, type FastifyRequest } from 'fastify'

class DevelopmentLogController extends LogController {
  // O resumo final já inclui a rota e o status, inclusive para respostas 404.
  override incomingRequest() {}

  override routeNotFound() {}

  override requestCompleted(
    error: Error | null | undefined,
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    if (error) {
      return super.requestCompleted(error, request, reply)
    }
    const { statusCode, elapsedTime } = reply
    const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info'
    const path = request.url.split('?')[0]
    request.log[level](
      `${request.method} ${path} -> ${statusCode} (${elapsedTime.toFixed(2)} ms)`,
    )
  }
}

export const developmentLogging = {
  logController: new DevelopmentLogController(),
  logger: {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: Boolean(process.stdout.isTTY),
        translateTime: 'SYS:HH:MM:ss.l',
        singleLine: true,
        ignore: 'pid,hostname,reqId',
        messageFormat: '{if reqId}[{reqId}] {end}{msg}',
      },
    },
  },
}
