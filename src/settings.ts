// Pure half of the settings feature: no document, no localStorage, so vitest can
// import it in its node environment. The DOM side lives in settingsStore.ts.
export const THEME_MODES = ['light', 'dark', 'system', 'schedule'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

// One palette per side: Light/Dark/System/Schedule still pick the side, and the
// side's palette is what shows. 'default' is megit's own look (the :root blocks).
export const DARK_PALETTES = ['default', 'nord', 'catppuccin-mocha', 'dracula', 'tokyo-night', 'gruvbox-dark', 'solarized-dark'] as const
export const LIGHT_PALETTES = ['default', 'catppuccin-latte', 'gruvbox-light', 'solarized-light'] as const
export type DarkPalette = (typeof DARK_PALETTES)[number]
export type LightPalette = (typeof LIGHT_PALETTES)[number]

export type Settings = {
  theme: ThemeMode
  lightFrom: string // 'HH:MM', local time; read only when theme is 'schedule'
  lightTo: string
  darkPalette: DarkPalette
  lightPalette: LightPalette
  fontFamily: string // '' = the bundled Ubuntu Mono stack declared on :root
  zoom: number
  avatars: boolean
  diffSplit: boolean
  pageSize: number // commits fetched per /api/graph request
  editor: string // command the toolbar's editor button runs with the repo path appended
}

export const ZOOM_MIN = 0.8
export const ZOOM_MAX = 1.6

// Four named sizes rather than a free stepper: nobody wants to hunt for 110%,
// and the buttons can then label themselves by example instead of by number.
export const ZOOM_PRESETS = [
  { id: 'sm', zoom: 0.8 },
  { id: 'md', zoom: 1 },
  { id: 'lg', zoom: 1.2 },
  { id: 'xl', zoom: 1.4 },
] as const

// Exactly one button is lit even for a zoom the presets never produced — one
// stored by an older build, or hand-edited in localStorage.
export const nearestPreset = (zoom: number) =>
  ZOOM_PRESETS.reduce((a, b) => (Math.abs(b.zoom - zoom) < Math.abs(a.zoom - zoom) ? b : a))

// How many commits one /api/graph request brings back. 150 fills a tall window
// with rows to spare and is the quickest to first paint on a 10k-commit repo;
// the larger steps trade that for fewer round-trips while scrolling.
export const PAGE_SIZES = [100, 150, 200, 500, 1000] as const

export const DEFAULTS: Settings = {
  theme: 'dark',
  lightFrom: '08:00',
  lightTo: '18:00',
  darkPalette: 'default',
  lightPalette: 'default',
  fontFamily: '',
  zoom: 1,
  avatars: true,
  diffSplit: false,
  pageSize: 150,
  editor: 'code',
}

// Snap before clamping so a float that arrived from repeated += 0.1 lands on a
// step instead of accumulating 1.3000000000000003 into storage.
export const clampZoom = (n: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 10) / 10))

export const isTime = (v: unknown): v is string =>
  typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

// Zero-padded HH:MM sorts as text, so the window needs no minute arithmetic.
// from > to is a window across midnight; equal times are light all day.
export function isLightAt(now: Date, from: string, to: string): boolean {
  const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  return from < to ? t >= from && t < to : t >= from || t < to
}

// The light hours as [start, end] percentages of a day, for the bar in Settings.
export function lightSpans(from: string, to: string): [number, number][] {
  const pct = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return (h * 60 + m) / 14.4
  }
  const a = pct(from), b = pct(to)
  const spans: [number, number][] = a < b ? [[a, b]] : a === b ? [[0, 100]] : [[0, b], [a, 100]]
  return spans.filter(([s, e]) => e > s)
}

// Null when there is nothing to wait for. Boundaries come from the local calendar
// rather than now + 24h, which lands an hour off across a daylight-saving change.
export function nextSwitch(now: Date, from: string, to: string): Date | null {
  if (from === to) return null
  const at = (day: number, time: string) => {
    const [h, m] = time.split(':').map(Number)
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, h, m)
  }
  const next = [at(0, from), at(0, to), at(1, from), at(1, to)].filter(d => d > now)
  return next.reduce((a, b) => (b < a ? b : a))
}

// The theme button in Schedule mode flips the theme only until the schedule's next
// switch, then the schedule takes over again. `until` is epoch ms; Infinity when the
// schedule never switches (equal times). Kept in memory: a reload drops it.
export type ThemeOverride = { theme: 'light' | 'dark'; until: number }

export function themeAt(
  now: Date,
  s: Pick<Settings, 'theme' | 'lightFrom' | 'lightTo'>,
  systemLight: boolean,
  override: ThemeOverride | null,
): 'light' | 'dark' {
  if (s.theme === 'system') return systemLight ? 'light' : 'dark'
  if (s.theme !== 'schedule') return s.theme
  if (override && now.getTime() < override.until) return override.theme
  return isLightAt(now, s.lightFrom, s.lightTo) ? 'light' : 'dark'
}

// Schedule mode's toggle: an active override is cancelled (back to the schedule),
// otherwise the scheduled theme is flipped until the next switch.
export function toggleOverride(now: Date, from: string, to: string, override: ThemeOverride | null): ThemeOverride | null {
  if (override && now.getTime() < override.until) return null
  return {
    theme: isLightAt(now, from, to) ? 'dark' : 'light',
    until: nextSwitch(now, from, to)?.getTime() ?? Infinity,
  }
}

// Field-by-field with a type check each, so a hand-edited or truncated value
// degrades to the default instead of poisoning the store with a string zoom.
export function parse(raw: string | null, defaults: Settings): Settings {
  if (!raw) return defaults
  let o: Partial<Settings>
  try {
    o = JSON.parse(raw) as Partial<Settings>
  } catch {
    return defaults
  }
  if (!o || typeof o !== 'object') return defaults
  return {
    theme: THEME_MODES.includes(o.theme!) ? o.theme! : defaults.theme,
    lightFrom: isTime(o.lightFrom) ? o.lightFrom : defaults.lightFrom,
    lightTo: isTime(o.lightTo) ? o.lightTo : defaults.lightTo,
    darkPalette: DARK_PALETTES.includes(o.darkPalette!) ? o.darkPalette! : defaults.darkPalette,
    lightPalette: LIGHT_PALETTES.includes(o.lightPalette!) ? o.lightPalette! : defaults.lightPalette,
    fontFamily: typeof o.fontFamily === 'string' ? o.fontFamily : defaults.fontFamily,
    zoom: typeof o.zoom === 'number' && Number.isFinite(o.zoom) ? clampZoom(o.zoom) : defaults.zoom,
    avatars: typeof o.avatars === 'boolean' ? o.avatars : defaults.avatars,
    diffSplit: typeof o.diffSplit === 'boolean' ? o.diffSplit : defaults.diffSplit,
    // Allow-list rather than a clamp: an arbitrary stored number would light no
    // option in the dialog and could ask the server for a page it caps anyway.
    pageSize: PAGE_SIZES.includes(o.pageSize as (typeof PAGE_SIZES)[number]) ? o.pageSize! : defaults.pageSize,
    editor: typeof o.editor === 'string' && o.editor.trim() ? o.editor : defaults.editor,
  }
}

// The family ends up in a CSS custom property, so quotes, backslashes, semicolons
// and braces come out first — the list is fixed today, but the sanitising is what
// makes that safe to relax later. A value that already names several families (the
// curated system stacks) must not be wrapped in quotes.
export function fontStack(family: string): string {
  const f = family.replace(/["'\\;{}]/g, '').trim()
  if (!f) return ''
  return `${f.includes(',') ? f : `'${f}'`}, 'Ubuntu Mono', ui-monospace, monospace`
}

export const DEFAULT_STACK = "'Ubuntu Mono', ui-monospace, monospace"
