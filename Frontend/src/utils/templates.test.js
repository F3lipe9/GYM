import { describe, it, expect } from 'vitest'
import { prefillSets, nextSet, buildEntriesFromTemplate } from './templates'
import { getSuggestionDetails } from './progression'

const workouts = [
  { id: 'a', date: '2026-01-01', exercises: [
    { exerciseId: 'bench-press', sets: [{ weight: 100, reps: 10 }, { weight: 100, reps: 11 }] }, // up
    { exerciseId: 'pec-fly', sets: [{ weight: 60, reps: 8 }, { weight: 60, reps: 6 }] }, // hold
  ] },
]
const details = getSuggestionDetails(workouts)

describe('prefillSets', () => {
  it('prefills placeholders only: nothing is typed and nothing is done', () => {
    expect(prefillSets(details, 'bench-press', 2)).toEqual([
      { weight: '', reps: '', done: false, phWeight: '105', phReps: '5' },
      { weight: '', reps: '', done: false, phWeight: '105', phReps: '5' },
    ])
  })

  it('hold → last session max reps at the top weight', () => {
    expect(prefillSets(details, 'pec-fly', 1)[0]).toMatchObject({ phWeight: '60', phReps: '8' })
  })

  it('no history → no prefill, at least one set', () => {
    expect(prefillSets(details, 'leg-press', 0)).toEqual([{ weight: '', reps: '', done: false }])
  })
})

describe('nextSet', () => {
  it('follows the typed values of the set above, else its placeholders', () => {
    expect(nextSet([{ weight: '110', reps: '', done: false, phWeight: '105', phReps: '5' }]))
      .toEqual({ weight: '', reps: '', done: false, phWeight: '110', phReps: '5' })
    expect(nextSet([{ weight: '', reps: '', done: false }])).toEqual({ weight: '', reps: '', done: false })
  })
})

describe('buildEntriesFromTemplate', () => {
  it('uses the same prefill and skips exercises that no longer exist', () => {
    const template = { exercises: [
      { exerciseId: 'bench-press', setCount: 3 },
      { exerciseId: 'gone', setCount: 2 },
    ] }
    const entries = buildEntriesFromTemplate(template, workouts, [{ id: 'bench-press' }])
    expect(entries).toHaveLength(1)
    expect(entries[0].sets).toEqual(prefillSets(details, 'bench-press', 3))
  })
})
