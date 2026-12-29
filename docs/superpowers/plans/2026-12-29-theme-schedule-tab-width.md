# Scheduled Theme and Tab Widths Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users run megit's theme on a schedule or follow the system, and keep long repo names from breaking the tab bar.

**Architecture:** Theme mode and hours join the localStorage settings store; `theme.ts` resolves them to light/dark and arms one timer for the next boundary. Tabs become a scroll container of shrinkable tabs, with middle truncation done by CSS on a name split in two.

**Tech Stack:** React 19, TypeScript, plain CSS, vitest (node environment, no jsdom).

**Spec:** `docs/superpowers/specs/2026-12-29-theme-schedule-tab-width-design.md`

## Global Constraints

- No new dependencies, no server changes.
- **Do not run `git commit` or `git rm`.** The user commits. Each task ends at a checkpoint instead.
- `package.json` and `pnpm-lock.yaml` hold unrelated staged changes. Leave them alone.
- Prefix pnpm/node commands with `export PATH="$HOME/.nvm/versions/node/v24.16.0/bin:$PATH"`.
- Modules imported by tests must not touch `document` or `localStorage`: pure logic goes in `settings.ts` and `paths.ts`.
- Schedule defaults: light from `08:00` to `18:00`, local time. New users start on Dark.
- Toast copy: `Auto theme off`, button `Undo`.
- Browser checks use an isolated `HOME`, never the real `~/.config/megit/config.json`. Stop only the server PID you started.

## Review Focus

1. Typing a time by keyboard passes through an empty value: typing must not be interrupted, and an abandoned edit returns to the last valid time (Task 2).
2. An upgrading user on Light, with or without other saved settings, stays on Light (Task 1 test, Task 2 browser check).
3. A laptop asleep across a boundary shows the right theme on return (Task 2).
4. Toggling several times quickly: one toast for leaving auto, and its Undo still restores auto (Task 2).
5. Names of 8 characters or fewer, and names with emoji, are never cut or garbled (Task 3).

---

### Task 1: Theme settings and schedule logic

**Files:**
- Modify: `src/settings.ts`, `src/settingsStore.ts`
- Test: `src/settings.test.ts`

**Interfaces (produces):**
- `THEME_MODES = ['light', 'dark', 'system', 'schedule'] as const`, `type ThemeMode`
- `Settings` gains `theme: ThemeMode`, `lightFrom: string`, `lightTo: string` (`HH:MM`, 24-hour)
- `isTime(v: unknown): v is string`
- `isLightAt(now: Date, from: string, to: string): boolean`
- `nextSwitch(now: Date, from: string, to: string): Date | null`

- [ ] **Step 1: Write the failing tests**

```ts
const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m)

describe('isLightAt', () => {
  it('includes the start and excludes the end', () => {
    expect(isLightAt(at(7, 59), '08:00', '18:00')).toBe(false)
    expect(isLightAt(at(8), '08:00', '18:00')).toBe(true)
    expect(isLightAt(at(17, 59), '08:00', '18:00')).toBe(true)
    expect(isLightAt(at(18), '08:00', '18:00')).toBe(false)
  })
  it('wraps past midnight', () => {
    expect(isLightAt(at(23), '20:00', '06:00')).toBe(true)
    expect(isLightAt(at(5), '20:00', '06:00')).toBe(true)
    expect(isLightAt(at(12), '20:00', '06:00')).toBe(false)
  })
  it('is light all day for equal times', () => {
    expect(isLightAt(at(3), '08:00', '08:00')).toBe(true)
  })
})

describe('nextSwitch', () => {
  it('finds the next boundary strictly after now', () => {
    expect(nextSwitch(at(7), '08:00', '18:00')).toEqual(at(8))
    expect(nextSwitch(at(8), '08:00', '18:00')).toEqual(at(18))
    expect(nextSwitch(at(18), '08:00', '18:00')).toEqual(new Date(2026, 5, 16, 8))
  })
  it('handles a window across midnight', () => {
    expect(nextSwitch(at(21), '20:00', '06:00')).toEqual(new Date(2026, 5, 16, 6))
  })
  it('has nothing to wait for when the times are equal', () => {
    expect(nextSwitch(at(3), '08:00', '08:00')).toBeNull()
  })
})

describe('parse: theme', () => {
  it('defaults to dark, 08:00 to 18:00', () => {
    expect(DEFAULTS).toMatchObject({ theme: 'dark', lightFrom: '08:00', lightTo: '18:00' })
  })
  it('keeps valid values', () => {
    const v = { theme: 'schedule', lightFrom: '20:00', lightTo: '06:30' }
    expect(parse(JSON.stringify(v), DEFAULTS)).toMatchObject(v)
  })
  it('falls back per field for invalid ones', () => {
    const p = parse('{"theme":"blue","lightFrom":"25:00","lightTo":"8:00"}', DEFAULTS)
    expect(p).toMatchObject({ theme: 'dark', lightFrom: '08:00', lightTo: '18:00' })
  })
  it('keeps a migrated light theme when older settings lack the field', () => {
    expect(parse('{"zoom":1.2}', { ...DEFAULTS, theme: 'light' }).theme).toBe('light')
  })
})
```

- [ ] **Step 2: Run `pnpm test -- settings`.** Expected: FAIL, the new exports are missing.
- [ ] **Step 3: Implement the interfaces in `settings.ts`.** `HH:MM` strings compare correctly as strings. Build boundaries with local `Date` setters for today and tomorrow, not by adding 24 hours, so daylight-saving days work.
- [ ] **Step 4: Seed the migration in `settingsStore.ts`.** Add `theme` to `seeded`: `'light'` if `localStorage['megit-theme'] === 'light'`, else `'dark'`. Extend the existing seeding comment to cover it.
- [ ] **Step 5: Run `pnpm test -- settings` and `pnpm exec tsc --noEmit`.** Expected: PASS, no type errors.
- [ ] **Step 6: Checkpoint.** Report the diff; do not commit.

---

### Task 2: Apply the theme, Undo toast, Settings control

**Files:**
- Modify: `src/theme.ts`, `src/Toast.tsx`, `src/SettingsDialog.tsx`, `src/styles.css`, `docs/architecture.md:53`, `CHANGELOG.md`

**Interfaces:**
- Consumes: everything Task 1 produces; `getSettings`, `setSetting`, `subscribe` from `settingsStore.ts`
- Produces: `toastInfo(m: string, action?: { label: string; run: () => void }): void` in `Toast.tsx`. `Theme`, `getTheme`, `toggleTheme`, `useTheme` keep their signatures, so `ThemeSwitch`, `DiffView` and `TerminalPanel` need no change.

- [ ] **Step 1: Add `toastInfo` to `Toast.tsx`.** Info toasts get class `toast info` and `role="status"`; `toastErr` keeps `role="alert"` and its look. The action is a real `<button>`: it runs the action, and the click bubbles to dismiss the toast. Same 6 second lifetime. CSS: `.toast.info` uses border colour `#5a80b0`.
- [ ] **Step 2: Rework `theme.ts`.**
  - Resolve from settings: `light`/`dark` as is, `system` from `matchMedia('(prefers-color-scheme: light)')`, `schedule` from `isLightAt`.
  - One `refresh()` clears the timer, resolves, applies and notifies **only if the result changed**, then arms a `setTimeout` to `nextSwitch` when the mode is `schedule`.
  - Call `refresh` on settings `subscribe`, media query `change`, window `focus`, and `visibilitychange`.
  - Still apply once at import, before React mounts, so there is no flash on load.
  - Stop writing `megit-theme`; the settings store now owns the value.
- [ ] **Step 3: Rework `toggleTheme`.** Remember the current mode, then `setSetting('theme', <opposite of the theme in use>)`. If the remembered mode was `system` or `schedule`, call `toastInfo('Auto theme off', { label: 'Undo', run: () => setSetting('theme', previous) })`.
- [ ] **Step 4: Replace the switch in `SettingsDialog.tsx`.** Use a `settings-seg` group labelled like the Diff view one (`role="group"`, `aria-labelledby`, `aria-pressed`), with buttons Light, Dark, System, Schedule at `var(--t1)` so "Schedule" fits the 232px column. Remove the `ThemeSwitch` import and the `.modal.settings .theme-switch` rule.
- [ ] **Step 5: Add the hours row, only for Schedule.** Label "Light from", then two `<input type="time">` joined by "to", with `aria-label`s "Light from" and "Light until". Make them **uncontrolled** (`defaultValue`): `onChange` saves only when `isTime(value)`, and `onBlur` puts the stored value back if the field is invalid. A controlled input would reset itself mid-typing.
- [ ] **Step 6: Update docs.** In `docs/architecture.md`, extend the theming paragraph: mode lives in settings, `theme.ts` resolves it, one timer plus a recheck on focus. Under `## [Unreleased]` / `### Added` in `CHANGELOG.md`:

```markdown
- **Automatic theme.** Settings → Theme can follow the system or a schedule (light 08:00–18:00 by
  default). Switching by hand turns it off, with Undo.
```

- [ ] **Step 7: Run `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build`.** Expected: all pass; main chunk size roughly unchanged.
- [ ] **Step 8: Check in the browser** (`verify` skill, isolated `HOME`, Playwright with a fake clock via `page.clock`):

| Do | Expect |
|---|---|
| Set only `megit-theme=light`, load; repeat with `megit-settings={"zoom":1.2}` also set | Light both times |
| Schedule at 17:59, advance 2 minutes | Turns dark, no toast |
| Schedule, jump the clock past 18:00 without firing timers, dispatch `focus` | Turns dark |
| Schedule, use the toolbar switch, then Undo; repeat with ⌘⇧0, and from System | Flips and toasts; Undo restores mode and theme |
| Schedule, toggle three times quickly, then Undo | One toast; Schedule is back |
| System, flip emulated `prefers-color-scheme` | Follows live |
| Type `09:30` by keyboard; then clear the field and tab away | 09:30 is saved; the cleared field shows 09:30 again |
| Pick each mode in Settings | No toast |

- [ ] **Step 9: Checkpoint.** Report results; do not commit.

---

### Task 3: Tab widths

**Files:**
- Modify: `src/paths.ts`, `src/TabBar.tsx`, `src/styles.css:82-104`, `CHANGELOG.md`
- Test: `src/paths.test.ts`

**Interfaces (produces):** `splitName(name: string): [head: string, tail: string]`. The head is empty when the name should never be cut.

- [ ] **Step 1: Write the failing tests**

```ts
describe('splitName', () => {
  it('keeps the last 6 characters as the tail', () => {
    expect(splitName('react-leasing-calculator-front')).toEqual(['react-leasing-calculator', '-front'])
  })
  it('leaves names of 8 characters or fewer whole', () => {
    expect(splitName('pedal-ui')).toEqual(['', 'pedal-ui'])
    expect(splitName('pedal-uis')).toEqual(['ped', 'al-uis'])
  })
  it('does not cut an emoji in half', () => {
    expect(splitName('project-🚲12345')).toEqual(['project-', '🚲12345'])
  })
})
```

- [ ] **Step 2: Run `pnpm test -- paths`.** Expected: FAIL, `splitName` is missing.
- [ ] **Step 3: Implement `splitName` in `paths.ts`.** Split by code point (`[...name]`), not by string index. Run the test again. Expected: PASS.
- [ ] **Step 4: Update `TabBar.tsx`.**
  - Wrap only the tabs in `<div className="tabs">`; the brand, `+` and cog stay outside it.
  - Render the label (including the worktree `⎇ ` prefix) as `<span className="tab-name"><span className="tab-head">…</span><span>…</span></span>`. Tabs with a non-empty head also get class `long`.
  - When `active` changes, scroll the active tab into view with `{ block: 'nearest', inline: 'nearest' }`.
  - `onWheel` on `.tabs`: when `deltaX` is 0, add `deltaY` to `scrollLeft`, so a plain mouse wheel works.
- [ ] **Step 5: Update the CSS.** These values decide the behaviour:

```css
.tabs { display: flex; gap: 2px; min-width: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.tab { flex: 0 0 auto; }
/* An explicit min-width: the automatic one is the full name, which would stop the tab shrinking. */
.tab.long { flex-shrink: 1; min-width: 96px; max-width: 180px; }
.tab-name { display: flex; min-width: 0; white-space: pre; }
.tab-head { overflow: hidden; text-overflow: ellipsis; }
```

  Add `flex-shrink: 0` to `.brand`, `.tab-add` and `.tab-cog`.
- [ ] **Step 6: Add to `CHANGELOG.md`** under `## [Unreleased]` / `### Changed`:

```markdown
- **Tab widths.** Long repo names are shortened in the middle, and tabs shrink, then scroll, when
  the window runs out of room.
```

- [ ] **Step 7: Run `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build`.** Expected: all pass.
- [ ] **Step 8: Check in the browser** with throwaway `git init` repos in the scratchpad and an isolated `HOME`, in both themes:

| Do | Expect |
|---|---|
| 2 repos, one named `react-leasing-calculator-front` | Long tab is at most 180px, reads `react-…-front`; short tab as before |
| 10 repos at a 1200px window | Long tabs shrink, none below 96px; `+` and cog visible |
| 30 repos | Row scrolls by wheel; `+` and cog visible; no visible scrollbar |
| Select an off-screen tab by reloading with it active | It is scrolled into view |
| Drag a tab to a new place while the row is scrolled | Reorders and persists after reload |
| Close, hover, worktree tab | × always visible, full path in tooltip, `⎇` still shown |

- [ ] **Step 9: Checkpoint.** Report results and take a screenshot for the user; do not commit.
