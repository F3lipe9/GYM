import type { ImportBody } from '../schemas'
import { WorkoutModel } from '../models/Workout'
import { ExerciseModel } from '../models/Exercise'
import { TemplateModel } from '../models/Template'
import { BodyweightModel } from '../models/Bodyweight'
import { SizeModel } from '../models/Size'
import { upsertLww, upsertSettings } from './sync'

/**
 * Bulk upload of a device's whole local dataset (the one-time import after the
 * first login). Built on the same last-write-wins upsert as the single-record
 * routes, so running it twice, or after some records were already synced, changes nothing.
 * Returns how many records were applied per collection.
 */
export async function importAll(body: ImportBody) {
  const count = async <T>(items: T[], apply: (item: T) => Promise<boolean>) => {
    let applied = 0
    for (const item of items) if (await apply(item)) applied++
    return applied
  }

  return {
    workouts: await count(body.workouts, (w) => upsertLww(WorkoutModel, { id: w.id }, w)),
    exercises: await count(body.exercises, (e) => upsertLww(ExerciseModel, { id: e.id }, e)),
    templates: await count(body.templates, (t) => upsertLww(TemplateModel, { id: t.id }, t)),
    bodyweight: await count(body.bodyweight, (b) => upsertLww(BodyweightModel, { id: b.id }, b)),
    sizes: await count(body.sizes, (s) => upsertLww(SizeModel, { date: s.date }, s)),
    settings: body.settings && (await upsertSettings(body.settings)) ? 1 : 0,
  }
}
