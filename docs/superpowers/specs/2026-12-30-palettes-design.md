# Colour palettes — one dark, one light

## Why

The user wants a few popular palettes, for taste. Colour only: no readability or
high-contrast goal. Builds on `2026-12-30-theme-tokens-design.md`, which put every
theme colour behind a CSS variable.

## Goals

- Ship **Nord** and **Catppuccin Mocha** (dark) and **Catppuccin Latte** (light), picked
  from the candidates on the design canvas's Themes page. Later the same day the user
  asked for the remaining candidates too: Dracula, Tokyo Night, Gruvbox Dark, Solarized Dark
  (dark) and Gruvbox Light, Solarized Light (light). Nine blocks cost ~2 KB gzipped together.
- The current look stays the default of each pair; nothing changes for anyone who
  doesn't open Settings.
- Light / Dark / System / Schedule and the ⌘⇧0 toggle work exactly as now: they choose
  light or dark, and the palette picked for that side is what shows.

## Non-goals / anti-goals

- No per-palette syntax, terminal-ANSI or diff colours: hljs, xterm's ANSI set and
  diff2html keep following light/dark as today.
- No user-defined palettes or colour editor.
- No measurable bundle cost: a palette is ~350 B gzipped of CSS in the main stylesheet.

## Approaches

1. **A dark palette and a light palette, picked separately** — chosen by the user. Keeps
   System and Schedule meaningful: they switch between the two picks.
2. A flat theme list (Dracula, Solarized Light, …) replacing light/dark — rejected:
   System and Schedule lose their point or need a pair per entry, which is (1) again.

Loading: palette blocks live in `styles.css` (chosen) rather than lazy-loaded per
palette — lazy loading saves under 1 KB and costs a flash of the default colours on
start.

## Design

- **Settings** (`settings.ts`): `darkPalette: 'default' | 'nord' | 'catppuccin-mocha'`,
  `lightPalette: 'default' | 'catppuccin-latte'`, from `DARK_PALETTES` /
  `LIGHT_PALETTES` const lists; `parse` allow-lists both, unknown → `'default'`.
- **Apply** (`theme.ts`): alongside `data-theme`, set `data-palette` on `<html>` to the
  current side's palette, removed for `'default'`. A palette change notifies the same
  listeners a theme change does, so the terminal re-reads `--bg`/`--fg`.
- **CSS**: one `:root[data-palette="<id>"]` block per palette after the light block,
  defining every colour variable the dark `:root` block does. Values from the canvas
  mock (`AppWindow.dc.html`, `.mw.p-nord` / `.p-mocha` / `.p-latte`) mapped to the app's
  variables, with 8 lanes from each palette's accents.
- **Settings dialog, Appearance**, under the Theme row: shown pickers follow the mode.

  ```
  Theme          [Light][Dark][System][Schedule]
  Dark palette   [megit ▾]   ← Dark, System, Schedule
  Light palette  [megit ▾]   ← Light, System, Schedule
  ```

  `<select>`s like Font; labels "megit", "Nord", "Catppuccin Mocha", "Catppuccin Latte".
  The graph preview above already reads the variables, so it previews live.
- **Guard test** (`themeTokens.test.ts`): each palette block defines exactly the dark
  block's colour variables.

## Left to the builder

Exact derived shades (hover, selected, head chip, search highlight) within each
palette's family; the canvas values are the starting point.
