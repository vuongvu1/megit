import { useSettings } from './settingsStore'
import { toggleTheme, useOverride, useTheme } from './theme'
import { nextSwitch } from './settings'

const Sun = () => (
  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <circle cx="9" cy="9" r="3.25" />
    <path d="M9 1.5V3M9 15v1.5M1.5 9H3M15 9h1.5M3.7 3.7l1 1M13.3 13.3l1 1M3.7 14.3l1-1M13.3 4.7l1-1" />
  </svg>
)

const Moon = () => (
  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 10.8A6.5 6.5 0 1 1 7.2 3a5.2 5.2 0 0 0 7.8 7.8z" />
  </svg>
)

const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Shows the theme in use; in Schedule mode a press holds the other theme until the
// next scheduled switch, and the note beside it says when the schedule resumes.
export default function ThemeSwitch() {
  const theme = useTheme()
  const override = useOverride()
  const other = theme === 'dark' ? 'light' : 'dark'
  const { theme: mode, lightFrom, lightTo } = useSettings()
  let label = `Switch to ${other} theme`
  if (mode === 'schedule') {
    if (override) label = `Return to scheduled ${other} theme`
    else {
      const next = nextSwitch(new Date(), lightFrom, lightTo)
      label = next ? `${theme === 'light' ? 'Light' : 'Dark'} until ${hhmm(next.getTime())}. Switch to ${other} now` : label
    }
  }
  return (
    <>
      {override && (
        <span className="theme-note">
          {override.until === Infinity ? 'Schedule paused' : `Schedule resumes ${hhmm(override.until)}`}
        </span>
      )}
      <button className="theme-btn" onClick={toggleTheme} aria-label={label} title={`${label} (⌘⇧0)`}>
        {theme === 'light' ? <Sun /> : <Moon />}
      </button>
    </>
  )
}
