import { useSyncExternalStore } from 'react'
import schemes from '../color'
import { load, save } from './storage'

const KEY = 'colorScheme'
const names = Object.keys(schemes)
const listeners = new Set()

let current = load(KEY, null)
if (!schemes[current]) current = names[0]

export const SCHEME_NAMES = names

export function getSchemeName() {
  return current
}

export function getColors() {
  return schemes[current]
}

// Writes the active scheme's hex values onto :root as CSS variables.
export function applyScheme() {
  const root = document.documentElement
  const colors = schemes[current]
  for (const [key, value] of Object.entries(colors)) root.style.setProperty(`--${key}`, value)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg)
}

export function setScheme(name) {
  if (!schemes[name]) return
  current = name
  save(KEY, name)
  applyScheme()
  listeners.forEach((l) => l())
}

function subscribe(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}

// Re-renders the caller when the scheme changes (needed for chart colors set in JS).
export function useScheme() {
  const name = useSyncExternalStore(subscribe, getSchemeName)
  return { name, colors: schemes[name], names, setScheme }
}
