import { afterAll, beforeAll, beforeEach } from 'vitest'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import request from 'supertest'
import { createApp } from '../src/app'
import type { Config } from '../src/config'

export const PASSWORD = 'correct horse battery staple'

export const config: Config = {
  port: 0,
  mongoUri: '',
  jwtSecret: 'test-secret-test-secret-test-secret-test',
  passwordHash: bcrypt.hashSync(PASSWORD, 4),
  corsOrigins: ['https://example.github.io'],
  tokenTtl: '1h',
  loginRateLimit: 1000,
}

/** Starts an in-memory MongoDB for the file and empties it before every test. */
export function useTestDb() {
  let mongod: MongoMemoryServer

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    await Promise.all(Object.values(mongoose.models).map((m) => m.init())) // build unique indexes
  })

  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})))
  })

  afterAll(async () => {
    await mongoose.disconnect()
    await mongod.stop()
  })
}

export const app = createApp(config)

export async function login(): Promise<string> {
  const res = await request(app).post('/auth/login').send({ password: PASSWORD })
  return res.body.token
}

export const T1 = '2026-01-01T10:00:00.000Z'
export const T2 = '2026-01-02T10:00:00.000Z'
export const T3 = '2026-01-03T10:00:00.000Z'

export const workout = (over: Record<string, unknown> = {}) => ({
  id: 'w1',
  date: '2026-01-01',
  exercises: [{ exerciseId: 'bench-press', sets: [{ weight: 135, reps: 8 }] }],
  createdAt: T1,
  updatedAt: T1,
  ...over,
})
