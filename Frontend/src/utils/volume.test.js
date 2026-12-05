import { describe, it, expect } from 'vitest'
import { getVolumeOverTime } from './volume'

const w = (date, sets, exerciseId = 'bench-press') => ({ id: date + Math.random(), date, exercises: [{ exerciseId, sets }] })
const s = (weight, reps) => ({ weight, reps })

describe('volume', () => {
  it('combines workouts on the same date and sorts ascending', () => {
    const out = getVolumeOverTime(
      [w('2026-01-03', [s(100, 5)]), w('2026-01-01', [s(50, 10)]), w('2026-01-03', [s(10, 10)])],
      'bench-press'
    )
    expect(out).toEqual([
      { date: '2026-01-01', volume: 500 },
      { date: '2026-01-03', volume: 600 },
    ])
  })

  it('ignores other exercises', () => {
    expect(getVolumeOverTime([w('2026-01-01', [s(100, 5)], 'squat')], 'bench-press')).toEqual([])
  })
})
