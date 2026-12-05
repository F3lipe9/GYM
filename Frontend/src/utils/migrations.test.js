import { describe, it, expect, beforeEach } from 'vitest'
import { runMigrations, SCHEMA_VERSION } from './migrations'
import { load, save } from './storage'

const snapshot = () => ({
  workouts: load('workouts'),
  templates: load('templates'),
  exercises: load('exercises'),
  draft: load('workout_draft'),
})

beforeEach(() => localStorage.clear())

describe('migrations', () => {
  it('v1 → v2 remaps position-based ids in workouts, templates and the draft', () => {
    save('workouts', [{ id: 'a', date: '2026-01-01', exercises: [{ exerciseId: 'default_0', sets: [{ weight: 100, reps: 5 }] }] }])
    save('templates', [{ id: 't', name: 'Push', createdAt: '2026-01-01T00:00:00.000Z', exercises: [{ exerciseId: 'default_5', setCount: 3 }] }])
    save('workout_draft', { date: '2026-01-02', entries: [{ exerciseId: 'default_1', sets: [] }], activeTemplateId: null })

    runMigrations()

    const { workouts, templates, draft } = snapshot()
    expect(workouts[0].exercises[0].exerciseId).toBe('bench-press')
    expect(templates[0].exercises[0].exerciseId).toBe('shoulder-press')
    expect(draft.entries[0].exerciseId).toBe('incline-bench')
    expect(load('schemaVersion')).toBe(SCHEMA_VERSION)
  })

  it('revives removed defaults that are still referenced, as custom exercises', () => {
    save('schemaVersion', 2)
    save('workouts', [{ id: 'a', date: '2026-01-01', exercises: [{ exerciseId: 'squat', sets: [{ weight: 200, reps: 5 }] }] }])

    runMigrations()

    const squat = load('exercises').find((e) => e.id === 'squat')
    expect(squat).toMatchObject({ name: 'Squat', isDefault: false })
    expect(load('exercises').some((e) => e.id === 'rdl')).toBe(false)
  })

  it('is idempotent: a second run changes nothing', () => {
    save('workouts', [{ id: 'a', date: '2026-01-01', exercises: [{ exerciseId: 'default_26', sets: [{ weight: 200, reps: 5 }] }] }])
    runMigrations()
    const first = JSON.stringify(snapshot())
    runMigrations()
    save('schemaVersion', 1) // force every step to run again
    runMigrations()
    expect(JSON.stringify(snapshot())).toBe(first)
  })

  it('v4 adds createdAt / updatedAt to every record and an id to bodyweight', () => {
    save('schemaVersion', 3)
    save('workouts', [
      { id: '1767268800000_abcde', date: '2026-01-01', exercises: [] }, // timestamp in the id
      { id: 'old-a', date: '2026-01-02', exercises: [] },
      { id: 'old-b', date: '2026-01-02', exercises: [] },
    ])
    save('templates', [{ id: 'split_1767268800000_ab', name: 'Push', createdAt: '2026-01-01T12:00:00.000Z', exercises: [] }])
    save('bodyweight', [{ date: '2026-01-01', weight: 180 }])
    save('sizes', [{ date: '2026-01-01', neck: 40 }])

    runMigrations()

    const [fromId, a, b] = load('workouts')
    expect(fromId.createdAt).toBe(new Date(1767268800000).toISOString())
    expect(fromId.updatedAt).toBe(fromId.createdAt)
    expect(a.createdAt.slice(0, 10)).toBe('2026-01-02')
    expect(a.createdAt < b.createdAt).toBe(true) // array order kept for same-date ties

    expect(load('templates')[0]).toMatchObject({ createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' })
    expect(load('bodyweight')[0]).toMatchObject({ id: 'bw_2026-01-01_0', date: '2026-01-01', weight: 180 })
    expect(load('bodyweight')[0].updatedAt).toBeTruthy()
    expect(load('sizes')[0]).toMatchObject({ neck: 40, createdAt: '2026-01-01T00:00:00.000Z' })
    expect(load('schemaVersion')).toBe(4)
  })

  it('v4 never overwrites existing timestamps', () => {
    save('schemaVersion', 3)
    const w = { id: 'x', date: '2026-01-01', exercises: [], createdAt: '2026-01-01T09:00:00.000Z', updatedAt: '2026-01-03T09:00:00.000Z' }
    save('workouts', [w])
    runMigrations()
    expect(load('workouts')).toEqual([w])
  })

  it('leaves up-to-date data untouched', () => {
    const workouts = [{ id: 'a', date: '2026-01-01', exercises: [{ exerciseId: 'bench-press', sets: [{ weight: 100, reps: 5 }] }] }]
    save('schemaVersion', SCHEMA_VERSION)
    save('workouts', workouts)
    runMigrations()
    expect(load('workouts')).toEqual(workouts)
    expect(load('exercises')).toBe(null)
  })
})
