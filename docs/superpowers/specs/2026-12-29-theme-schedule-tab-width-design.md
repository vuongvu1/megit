# Scheduled theme and tab widths

Two small, independent UI changes that ship together.

**Status:** approved 2026-12-29

## Intent

- **Theme:** switch light/dark by time of day, at hours the user picks. "Follow system" alone is
  not enough: the page sees what the browser reports, and the browser can override the OS.
- **Tabs:** long repo names make very wide tabs, and enough tabs push `+` and the settings cog off
  screen.

Items marked *(call)* were filled in while writing this up, not decided in conversation.

## 1. Theme

### Behaviour

Settings → Appearance → Theme becomes a segmented control, replacing the switch there:

    Theme    [ Light | Dark | System | Schedule ]
             Light from [08:00] to [18:00]        <- only for Schedule

- **Schedule** defaults to light 08:00-18:00, local time. Hours use native `<input type="time">`.
- The theme changes at the boundary, and is rechecked when the page regains focus or visibility,
  because a sleeping laptop does not fire timers on time.
- **System** follows `prefers-color-scheme` live.
- The toolbar switch stays and always shows the theme in use.
- Using the toolbar switch or Cmd/Ctrl+Shift+0 on **System** flips the theme, sets the mode
  to that fixed theme, and shows a toast: "Auto theme off" with **Undo**. Undo restores the
  previous mode.
- On **Schedule** it is a temporary override instead: the other theme holds until the next
  scheduled switch, then the schedule resumes. The mode is unchanged, so there is no toast;
  "Schedule resumes HH:MM" shows beside the button, and a second press cancels the override.
  It lives in memory only: a reload returns to the schedule. *(call, 2026-12-29 redesign)*
- Picking a mode in Settings shows no toast; the choice is already explicit. *(call)*
- The configured hours survive turning Schedule off. *(call)*
- A window may cross midnight (from 20:00 to 06:00). Equal times mean light all day. Clearing a
  time field is ignored and keeps the last valid value. *(call)*
- Existing users keep their current theme; new users still start on Dark. *(call)*

### Build

- `settings.ts` (pure): add `theme`, `lightFrom`, `lightTo` with validation in `parse`, plus
  `isLightAt(now, from, to)` and `nextSwitch(now, from, to)`.
- `settingsStore.ts`: seed `theme` from the legacy `megit-theme` key, as `diffSplit` already does.
- `theme.ts`: resolve light/dark from the settings and notify listeners only when the result
  changes. One `setTimeout` to the next boundary, armed only on Schedule.
- `Toast.tsx`: add an info toast with an optional action button. Error toasts are unchanged. Info
  uses `role="status"`, not `alert`, and the same 6 second lifetime.

## 2. Tabs

### Behaviour

- A tab fits its name up to 180px. When space runs out, tabs shrink to 104px (120px for
  worktrees), the least that still shows the "...", then the tab row scrolls sideways. Names
  shorter than the minimum keep their natural width. *(call)*
- `+` follows the last tab, and `+` and the cog stay visible outside the scrolling area.
- The active tab is scrolled into view when it changes.
- Long names are cut in the middle (`react-leasin...-front`), so shared prefixes stay
  distinguishable. The full path is still shown on hover.
- The scrollbar is hidden; the row scrolls by wheel or trackpad. *(call)*
- Close buttons, drag reordering and worktree styling keep working as today.

### Build

- `TabBar.tsx`: wrap the tabs in a scroll container. Split each name into a head that shrinks with
  `text-overflow: ellipsis` and a fixed 6-character tail, the most that still leaves room for the
  head at the minimum width. No measuring in JS.
- The split is a pure helper in `paths.ts`.

## Approaches

**Theme storage.** Picked: the existing localStorage settings store plus one timer. Rejected:
server config, which loads after first paint and would flash the wrong theme; polling the clock,
which does needless work.

**Manual override.** Picked: switch at once, then a toast with Undo. Rejected: confirm first, which
adds a click to every override and opens a dialog from a shortcut.

**Tab sizing.** Picked: fit the name up to a limit, then shrink, then scroll. Rejected: equal
widths, which waste space on short names; a limit with scrolling only, which hides tabs sooner.

## Constraints and non-goals

- No new dependencies and no server changes.
- No sunrise/sunset by location, no per-weekday hours, no tab width setting.
- No live sync of the theme between several open megit windows; there is none today.

## Checks

- Unit tests: `isLightAt` and `nextSwitch` (inside, outside, exact boundaries, across midnight,
  equal times), `parse` fallbacks for the new fields, and the name split.
- In the browser: override and Undo from System and Schedule, a boundary passing, and tabs at 2, 10
  and 30 repos including drag reordering.
- Update `docs/architecture.md` and the changelog's Unreleased section.
