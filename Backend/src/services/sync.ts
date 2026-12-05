import type { Model } from 'mongoose'
import { USER_ID } from '../config'
import { WorkoutModel } from '../models/Workout'
import { ExerciseModel } from '../models/Exercise'
import { TemplateModel } from '../models/Template'
import { BodyweightModel } from '../models/Bodyweight'
import { SizeModel } from '../models/Size'
import { SettingsModel } from '../models/Settings'

// Internal fields never leave the server.
const PUBLIC = { _id: 0, userId: 0 } as const

type Key = { id: string } | { date: string }
interface Stamped { updatedAt: string }

/**
 * Idempotent last-write-wins upsert. The client generates ids and timestamps, so
 * replaying the same request (an offline retry) is harmless, and a stale write
 * that arrives late never clobbers a newer one. Writing a live record over a
 * tombstone with a newer updatedAt brings it back.
 * Returns whether the incoming record was applied.
 */
export async function upsertLww<T extends Stamped>(model: Model<any>, key: Key, record: T): Promise<boolean> {
  const filter = { userId: USER_ID, ...key }
  const existing = await model.findOne(filter, { updatedAt: 1 }).lean<Stamped>()
  if (existing && existing.updatedAt > record.updatedAt) return false

  await model.replaceOne(filter, { ...record, ...filter }, { upsert: true })
  return true
}

/**
 * Soft delete: the record stays as a tombstone so other devices learn it is gone
 * instead of re-uploading it. Deleting an unknown id is a no-op (idempotent).
 */
export async function softDelete(model: Model<any>, id: string, at: string): Promise<void> {
  await model.updateOne(
    { userId: USER_ID, id, updatedAt: { $lte: at } },
    { $set: { deletedAt: at, updatedAt: at } }
  )
}

/** Everything the client needs to rebuild its state, tombstones included. */
export async function getSnapshot() {
  const all = (model: Model<any>) => model.find({ userId: USER_ID }, PUBLIC).lean()
  const [workouts, exercises, templates, bodyweight, sizes, settings] = await Promise.all([
    all(WorkoutModel),
    all(ExerciseModel),
    all(TemplateModel),
    all(BodyweightModel),
    all(SizeModel),
    SettingsModel.findOne({ userId: USER_ID }, PUBLIC).lean(),
  ])
  return { workouts, exercises, templates, bodyweight, sizes, settings: settings ?? null }
}

export async function upsertSettings(settings: { sizeUnit: 'cm' | 'in'; updatedAt: string }): Promise<boolean> {
  const existing = await SettingsModel.findOne({ userId: USER_ID }, { updatedAt: 1 }).lean<Stamped>()
  if (existing && existing.updatedAt > settings.updatedAt) return false
  await SettingsModel.replaceOne({ userId: USER_ID }, { ...settings, userId: USER_ID }, { upsert: true })
  return true
}
