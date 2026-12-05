const pad = (n) => String(n).padStart(2, '0')

// 'YYYY-MM-DD' in the device's local timezone. Never goes through UTC, so a
// late-evening workout does not roll over to tomorrow's date.
export function localISODate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Local midnight of a 'YYYY-MM-DD' string.
export function parseLocalDate(iso) {
  return new Date(iso + 'T00:00:00')
}

// Chronological order for workouts: by date, then createdAt to break same-day ties.
export function compareWorkouts(a, b) {
  return a.date.localeCompare(b.date) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
}
