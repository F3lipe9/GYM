import { getSuggestionDetails } from './progression'
import { makeId } from './id'

// localStorage key for the in-progress Log Workout session.
export const DRAFT_KEY = 'workout_draft'

const emptySet = () => ({ weight: '', reps: '', done: false })

// Sets for a newly added exercise. With history, each set carries the suggested weight
// and reps as placeholders (phWeight / phReps) — shown gray, committed when the set is
// marked done. Without history the sets are simply empty.
export function prefillSets(details, exerciseId, setCount = 1) {
  const d = details.get(exerciseId)
  return Array.from({ length: Math.max(1, setCount) }, () =>
    d ? { ...emptySet(), phWeight: String(d.suggested), phReps: String(d.prefillReps) } : emptySet()
  )
}

// An extra set on an existing exercise: placeholders follow the set above it.
export function nextSet(sets) {
  const last = sets[sets.length - 1]
  const phWeight = last && (last.weight !== '' ? last.weight : last.phWeight)
  const phReps = last && (last.reps !== '' ? last.reps : last.phReps)
  return phWeight && phReps ? { ...emptySet(), phWeight, phReps } : emptySet()
}

// Build Log Workout entries from a split (template), prefilled via prefillSets.
// Exercises that no longer exist are skipped.
export function buildEntriesFromTemplate(template, workouts, exercises) {
  const details = getSuggestionDetails(workouts)
  const validIds = new Set(exercises.map((e) => e.id))

  return template.exercises
    .filter((t) => validIds.has(t.exerciseId))
    .map((t) => ({ exerciseId: t.exerciseId, sets: prefillSets(details, t.exerciseId, t.setCount) }))
}

// Structure-only snapshot of the current session: exercises + set counts, no weights.
export function exercisesFromEntries(entries) {
  return entries.map((e) => ({ exerciseId: e.exerciseId, setCount: e.sets.length }))
}

export function templateFromEntries(name, entries) {
  return {
    id: makeId('split_'),
    name,
    createdAt: new Date().toISOString(),
    exercises: exercisesFromEntries(entries),
  }
}
