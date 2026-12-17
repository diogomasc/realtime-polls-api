import { readEnv } from './env.ts'
import { createServer } from './create-server.ts'

const env = readEnv(process.env)
const app = await createServer(env)
try {
  const address = await app.listen({ host: env.HOST, port: env.PORT })
  app.log.info(`Swagger UI: ${address}/docs/`)
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await app.close()
    })
  }
} catch (error) {
  app.log.error(error)
  await app.close()
  process.exitCode = 1
}
