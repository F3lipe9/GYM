// Local playground: runs the API against a throwaway in-memory MongoDB, no Atlas needed.
//   npm run dev:memory            → http://localhost:3000, password "dev"
// Data is lost when the process stops.
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../src/app'

async function main() {
  const mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())

  const port = Number(process.env.PORT ?? 3000)
  const app = createApp({
    port,
    mongoUri: mongod.getUri(),
    jwtSecret: 'dev-only-secret-dev-only-secret-dev-only',
    passwordHash: bcrypt.hashSync(process.env.DEV_PASSWORD ?? 'dev', 4),
    corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
    tokenTtl: '24h',
    loginRateLimit: 1000,
  })
  app.listen(port, () => console.log(`GymLog API (in-memory DB) on http://localhost:${port}, password "dev"`))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
