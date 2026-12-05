import 'dotenv/config'
import mongoose from 'mongoose'
import { createApp } from './app'
import { loadConfig } from './config'

async function main() {
  const config = loadConfig()
  await mongoose.connect(config.mongoUri)
  console.log('Connected to MongoDB')

  const server = createApp(config).listen(config.port, () => {
    console.log(`GymLog API listening on port ${config.port}`)
  })

  const shutdown = () => {
    server.close(() => {
      mongoose.disconnect().finally(() => process.exit(0))
    })
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
