# Theme tokens — every colour through a variable

## Why

An audit after the search-bar redesign found the two themes only *look* consistent because
the dark one hides raw colour literals. Light theme failed contrast on file-status letters
(`#e5c07b` on white ≈ 1.7:1) and graph lanes; the danger red, the splitter highlight and the
control-border colour were literals repeated across files. The user also wants a few popular
colour palettes later (taste, colour only — no high-contrast/readability goal). A palette is
a set of variable values, so every colour must go through a variable first.

## Goals

- No theme-dependent colour literal outside the `:root` / `:root[data-theme="light"]` blocks,
  in CSS or TSX.
- Light theme: status letters ≥4.5:1 on the panel, lanes visibly distinct on the light ground.
- Dark theme: pixel-identical except where a literal was replaced by `--accent` (splitter /
  resizer hover, info toast border — intentionally brighter, now matches focus colour).

## Non-goals

- Extra palettes (next step, separate design).
- Re-theming diff2html (its own `--d2h-*` light/dark variables already switch), hljs, xterm.
- Font-size / radius consolidation: audited, the outliers are deliberate (18/21px are the
  zoom-preset previews, 10px is a glyph, 15px is the button size, 7px is the control radius
  of the settings redesign, 13px the pill switch). No change.

## Design

New variables, both themes: `--danger`, `--added`, `--modified`, `--renamed`, `--edge`
(hoisted from `.dialog` and `.searchbar`, which defined it twice), `--lane-0` … `--lane-7`.

- Dark values = today's literals (One Dark), so dark is unchanged.
- Light values = GitHub Primer light shades (same family the terminal's light ANSI already uses).
- `GraphView.color(l)` returns `var(--lane-N)`; SVG `stroke` and inline `background` both
  resolve it, so no theme subscription in React — the theme switch is a pure CSS repaint.
- `CommitPanel` status colours → `var(--modified)` etc.
- Kept as literals on purpose: `.day-bar` night/day illustration, `.repo-logo` white icon
  tile and its white initials.

## Approaches considered

1. **CSS variables, `color()` returns `var()`** — chosen. Zero JS, zero re-render on switch.
2. Read `useTheme()` in GraphView/CommitPanel and pick from a JS palette — re-renders every
   row on switch and keeps colours in two languages.
3. Leave lanes alone, fix only text colours — leaves the blocker for palettes in place.
