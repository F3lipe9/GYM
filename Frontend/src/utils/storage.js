export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key)
    return raw !== null ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

// Never throws. Returns { ok: true } or { ok: false, error } (quota exceeded,
// storage disabled, …) so callers can keep unsaved data instead of losing it.
export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return { ok: true }
  } catch (error) {
    return { ok: false, error }
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // nothing to clean up
  }
}
