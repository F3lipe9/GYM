import { localISODate, parseLocalDate } from './dates'

// Consecutive days with a workout, counting back from today (0 if none today).
export function calcStreak(workouts, today = localISODate()) {
  const dates = new Set(workouts.map((w) => w.date.slice(0, 10)))
  const cursor = parseLocalDate(today)
  let streak = 0
  while (dates.has(localISODate(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}
