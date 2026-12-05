import { describe, it, expect } from 'vitest'
import { getPRs, e1RM, maxRepsAtOrAbove, getSetMarkers } from './prs'

const w = (date, sets, exerciseId = 'bench-press') => ({ id: date, date, exercises: [{ exerciseId, sets }] })
const s = (weight, reps) => ({ weight, reps })

describe('top weight', () => {
  it('tracks the top weight, with the reps of the first set at that weight', () => {
    const prs = getPRs([
      w('2026-01-01', [s(100, 8), s(120, 3), s(120, 5)]),
      w('2026-01-02', [s(110, 10)]),
    ])
    expect(prs['bench-press']).toMatchObject({ weight: 120, reps: 3, date: '2026-01-01' })
  })

  it('a later equal weight does not replace the PR', () => {
    const prs = getPRs([w('2026-01-05', [s(120, 6)]), w('2026-01-01', [s(120, 3)])])
    expect(prs['bench-press'].date).toBe('2026-01-01')
  })

  it('an entry with zero sets is ignored (no -Infinity PR, no crash)', () => {
    expect(getPRs([w('2026-01-01', [])])).toEqual({})
    const prs = getPRs([w('2026-01-01', [s(50, 5)]), w('2026-01-02', [])])
    expect(prs['bench-press'].weight).toBe(50)
  })
})

describe('e1RM', () => {
  it('a single is the actual weight; otherwise Epley', () => {
    expect(e1RM(200, 1)).toBe(200)
    expect(e1RM(100, 10)).toBeCloseTo(133.33, 2)
    expect(e1RM(150, 6)).toBe(180)
  })

  it('best e1RM is taken across all sets in all workouts', () => {
    const prs = getPRs([w('2026-01-01', [s(100, 10), s(150, 6)]), w('2026-01-02', [s(160, 3)])])
    expect(prs['bench-press'].best1RM).toEqual({ value: 180, estimated: true, weight: 150, reps: 6, date: '2026-01-01' })
  })

  it('is labelled as actual when it comes from a 1-rep set', () => {
    const prs = getPRs([w('2026-01-01', [s(150, 6)]), w('2026-01-02', [s(185, 1)])])
    expect(prs['bench-press'].best1RM).toMatchObject({ value: 185, estimated: false })
  })

  it('sets above 12 reps do not count', () => {
    const prs = getPRs([w('2026-01-01', [s(100, 20), s(100, 12)])])
    expect(prs['bench-press'].best1RM.value).toBe(140) // from the 12, not the 20
    expect(getPRs([w('2026-01-01', [s(100, 13)])])['bench-press'].best1RM).toBe(null)
  })
})

describe('PR markers', () => {
  const pr = getPRs([w('2026-01-01', [s(100, 10), s(150, 6), s(120, 8)])])['bench-press'] // best e1RM 180

  it('max reps at a weight or heavier', () => {
    expect(maxRepsAtOrAbove(pr, 100)).toBe(10)
    expect(maxRepsAtOrAbove(pr, 110)).toBe(8)
    expect(maxRepsAtOrAbove(pr, 150)).toBe(6)
    expect(maxRepsAtOrAbove(pr, 155)).toBe(0)
  })

  it('"↑ 1RM": the e1RM beats the all-time best; a tie does not', () => {
    expect(getSetMarkers(pr, 150, 7).oneRM).toBe(true)
    expect(getSetMarkers(pr, 150, 6).oneRM).toBe(false) // tie
    expect(getSetMarkers(pr, 185, 1).oneRM).toBe(true)
    expect(getSetMarkers(pr, 100, 20).oneRM).toBe(false) // > 12 reps never counts
  })

  it('"↑ REP": more reps than ever at this weight or heavier', () => {
    expect(getSetMarkers(pr, 120, 9).rep).toBe(true)
    expect(getSetMarkers(pr, 120, 8).rep).toBe(false)
    expect(getSetMarkers(pr, 110, 9).rep).toBe(true) // 9 > the 8 done at 120
    expect(getSetMarkers(pr, 100, 9).rep).toBe(false) // 10 already done at 100
    expect(getSetMarkers(pr, 155, 1).rep).toBe(true) // never lifted this heavy
  })

  it('both can show on one set', () => {
    expect(getSetMarkers(pr, 150, 8)).toEqual({ oneRM: true, rep: true })
  })

  it('a rep PR without a 1RM PR', () => {
    expect(getSetMarkers(pr, 100, 11)).toEqual({ oneRM: false, rep: true })
  })

  it('incomplete input shows nothing', () => {
    expect(getSetMarkers(pr, 0, 5)).toEqual({ oneRM: false, rep: false })
    expect(getSetMarkers(pr, 100, 0)).toEqual({ oneRM: false, rep: false })
  })
})
