import { useSyncExternalStore } from 'react'
import darkHl from 'highlight.js/styles/github-dark.css?raw'
import lightHl from 'highlight.js/styles/github.css?raw'
import { isLightAt, nextSwitch } from './settings'
import { getSettings, setSetting, subscribe } from './settingsStore'
import { toastInfo } from './Toast'

export type Theme = 'dark' | 'light'

const systemLight = window.matchMedia('(prefers-color-scheme: light)')

// The mode is a setting; what it means right now is worked out here.
const resolve = (): Theme => {
  const { theme: mode, lightFrom, lightTo } = getSettings()
  if (mode === 'system') return systemLight.matches ? 'light' : 'dark'
  if (mode === 'schedule') return isLightAt(new Date(), lightFrom, lightTo) ? 'light' : 'dark'
  return mode
}

let theme = resolve()
const listeners = new Set<() => void>()

// Both hljs themes target the same .hljs-* classes, so they can't be
// static-imported together; one managed <style> holds the active one.
const hlStyle = document.createElement('style')
document.head.appendChild(hlStyle)

const apply = () => {
  document.documentElement.dataset.theme = theme
  hlStyle.textContent = theme === 'dark' ? darkHl : lightHl
}
apply()

let timer: ReturnType<typeof setTimeout> | undefined
const refresh = () => {
  clearTimeout(timer)
  const { theme: mode, lightFrom, lightTo } = getSettings()
  const next = mode === 'schedule' ? nextSwitch(new Date(), lightFrom, lightTo) : null
  if (next) timer = setTimeout(refresh, next.getTime() - Date.now())
  const now = resolve()
  if (now === theme) return
  theme = now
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

export const toggleTheme = () => {
  const mode = getSettings().theme
  setSetting('theme', theme === 'dark' ? 'light' : 'dark')
  if (mode === 'system' || mode === 'schedule')
    toastInfo('Auto theme off', { label: 'Undo', run: () => setSetting('theme', mode) })
}

// Listed in shortcuts.ts for the Settings dialog — change one, change both.
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'Digit0') {
    e.preventDefault()
    toggleTheme()
  }
})

export const useTheme = () =>
  useSyncExternalStore(cb => {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }, getTheme)
