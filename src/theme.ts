import { useSyncExternalStore } from 'react'
import darkHl from 'highlight.js/styles/github-dark.css?raw'
import lightHl from 'highlight.js/styles/github.css?raw'
import { nextSwitch, themeAt, toggleOverride, type ThemeOverride } from './settings'
import { getSettings, setSetting, subscribe } from './settingsStore'
import { toastInfo } from './Toast'

export type Theme = 'dark' | 'light'

const systemLight = window.matchMedia('(prefers-color-scheme: light)')

// Schedule mode's temporary flip from the theme button — see ThemeOverride.
let override: ThemeOverride | null = null

// The mode is a setting; what it means right now is worked out here.
const resolve = (): Theme => themeAt(new Date(), getSettings(), systemLight.matches, override)

// The current side's palette; 'default' = the :root blocks, no attribute.
const resolvePalette = (t: Theme) => getSettings()[t === 'dark' ? 'darkPalette' : 'lightPalette']

let theme = resolve()
let palette = resolvePalette(theme)
const listeners = new Set<() => void>()

// Both hljs themes target the same .hljs-* classes, so they can't be
// static-imported together; one managed <style> holds the active one.
const hlStyle = document.createElement('style')
document.head.appendChild(hlStyle)

const apply = () => {
  const root = document.documentElement
  root.dataset.theme = theme
  if (palette === 'default') delete root.dataset.palette
  else root.dataset.palette = palette
  hlStyle.textContent = theme === 'dark' ? darkHl : lightHl
}
apply()

let timer: ReturnType<typeof setTimeout> | undefined
const refresh = () => {
  clearTimeout(timer)
  const { theme: mode, lightFrom, lightTo } = getSettings()
  const next = mode === 'schedule' ? nextSwitch(new Date(), lightFrom, lightTo) : null
  if (next) timer = setTimeout(refresh, next.getTime() - Date.now())
  // expired, or the mode left Schedule: drop it so it can't come back later
  const was = override
  if (override && (mode !== 'schedule' || Date.now() >= override.until)) override = null
  const now = resolve()
  const pal = resolvePalette(now)
  if (now === theme && pal === palette && override === was) return
  theme = now
  palette = pal
  apply()
  listeners.forEach(l => l())
}
refresh()
subscribe(refresh)
systemLight.addEventListener('change', refresh)
// Timers stall while a laptop sleeps, so coming back to the page rechecks the clock.
window.addEventListener('focus', refresh)
document.addEventListener('visibilitychange', refresh)

export const getTheme = () => theme

export const getPalette = () => palette

export const getOverride = () => override

// Schedule: a flip that lasts until the next scheduled switch (a second press
// cancels it). Any other mode: a plain light/dark switch.
export const toggleTheme = () => {
  const { theme: mode, lightFrom, lightTo } = getSettings()
  if (mode === 'schedule') {
    override = toggleOverride(new Date(), lightFrom, lightTo, override)
    refresh()
    return
  }
  setSetting('theme', theme === 'dark' ? 'light' : 'dark')
  if (mode === 'system')
    toastInfo('Auto theme off', { label: 'Undo', run: () => setSetting('theme', mode) })
}

// Listed in shortcuts.ts for the Settings dialog — change one, change both.
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'Digit0') {
    e.preventDefault()
    toggleTheme()
  }
})

const sub = (cb: () => void) => {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export const useTheme = () => useSyncExternalStore(sub, getTheme)
// The terminal reads its colours from CSS, so a palette switch on the same side must reach it too.
export const usePalette = () => useSyncExternalStore(sub, getPalette)
export const useOverride = () => useSyncExternalStore(sub, getOverride)
