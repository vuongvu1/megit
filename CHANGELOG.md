# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The public
surface covered by semver is the CLI (`megit`, `megit start`, `megit stop`, `PORT`) and the
config file (`~/.config/megit/config.json`). The HTTP API under `/api` is internal to the
bundled UI and may change in any release.

## [Unreleased]

### Fixed

- Unticking *Amend last commit* removes the message it copied in, unless you edited it, so it can't slip into the next commit.

### Changed

- The Commit button always shows its staged count, so a disabled `Commit 0` says why it can't commit.

## [1.5.0] - 2026-12-31

### Added

- **Keyboard access to the graph**: Tab reaches the commit list, ↑/↓ announce rows to screen
  readers, and Shift+F10 or the Menu key opens the selected row's menu.
- **Context menus work from the keyboard**: ↑/↓/Home/End move between items, Enter runs one,
  Esc or Tab closes the menu and puts focus back.
- **Copy feedback**: the commit hash in the commit panel is now a button, and every copy action
  shows a "Copied" toast.

### Changed

- **Naming prompts are in-app dialogs**: new branch, tag, rename, upstream and stash messages
  no longer use the browser's `prompt()`. They follow the theme, and a name git would refuse
  (a space, `..`, a trailing `.lock`…) is flagged as you type instead of failing afterwards.
- Settings and Add project are native modal dialogs, so the page behind them is inert to
  screen readers and the mouse too, not just to Tab.
- **Diff view loads 3× less code**: 335 kB instead of 1 MB, by highlighting 51 common languages
  instead of all ~190. Other file types show as plain text.
- **Selecting a commit stays fast deep in history**: only the rows that change re-render, so a
  click with 2,000 commits loaded takes 11 ms instead of 82 ms. A new commit or a push no
  longer re-renders the graph twice: 189 ms instead of 496 ms with 5,100 commits loaded.
- **Faster reloads**: the hashed files under `/assets/` are cached for good, so a reload no
  longer asks the server about each one.
- **Fewer avatar lookups**: an author with no Gravatar is remembered for a week, instead of
  costing a request and a console 404 on every reload.

### Fixed

- **Shortcuts no longer reach past an open dialog**: `r` (refresh + fetch), the arrow keys, ⌘F
  and ⌘J did nothing visible in Settings but acted on the page behind it.
- **Esc closes one thing at a time**: in a dialog, context menu or the commit-message editor it no
  longer closes the search bar too. Esc now closes the diff overlay, then search.
- **Commit messages stay readable in narrow windows**: with the detail panel open in a small
  window the message column shrank to nothing. The branch-label column now gives way first.
- **Search matches stay visible in long messages**: a match past the column's edge was hidden
  behind the "…". The text around the match is trimmed instead.
- **Menus stop offering git actions that can't do anything**: no Cherry-pick on a commit already
  in the current branch, no Revert on one that isn't, and no Merge or Rebase for a branch already
  merged.
- **Worktree change counts follow the name**, as `name (3)`, instead of sitting in a column the
  delete button pushed out of line. The delete button now floats over the row on hover, so it
  no longer takes room from every name.
- **Bigger close button on the diff**: 26 px instead of 16 px, the same X as the dialogs, and
  named "Close diff" for screen readers.

### Security

- **Cross-site writes refused**: a web page could POST a form to the local API (no CORS
  preflight). That was enough to register megit's launch directory as a repo. Writes from a
  non-loopback `Origin` now get 403, and `POST /api/repos` without a path gets 400.

## [1.4.0] - 2026-12-31

### Added

- **Colour palettes**: pick Nord, Catppuccin Mocha, Dracula, Tokyo Night, Gruvbox Dark or Solarized
  Dark for the dark theme, and Catppuccin Latte, Gruvbox Light or Solarized Light for the light
  one (Settings › Appearance). System and Schedule switch between your two picks.

### Fixed

- **Light theme**: file-status letters and graph lanes use darker shades that stay readable
  on a white background. Splitters and info toasts use the accent colour.

## [1.3.0] - 2026-12-30

### Added

- **Search button** in the toolbar, next to the theme button (⌘F still works).

### Changed

- **Search bar** is a row under the toolbar instead of floating over the graph, and opening it
  no longer moves the list. Matching text is highlighted in each row.
- **"Latest N commits" / "All history"** replaces the globe button and stays chosen while you
  type; All history searches as you type and cancels outdated searches.
- **Search status** reads "3 of 7", "No matches" or "Searching… 7 so far", and is announced to
  screen readers. Esc closes the bar and returns focus to where it was.
- **Why it matched.** A commit found by its author, email or message body says so in its row.

## [1.2.0] - 2026-12-29

### Added

- **Ahead/behind counts on branch chips** (↑ to push, ↓ to pull), as of the last fetch.
- **Publish branch.** Push reads "Publish branch" when the branch has no upstream yet.
- **Add project** lists symlinked folders and reopens at the last folder you browsed.

### Changed

- **Toolbar.** Git actions sit beside the repo path, and only the action the branch needs next
  (Pull or Push) is highlighted. Toolbar icon buttons are borderless.
- **Theme button on a schedule** now overrides the theme only until the next scheduled switch,
  instead of turning the schedule off. On other modes it still just switches light/dark.
- **Commit list.** Merge commits are dimmed, dates drop the year unless it isn't the current one,
  and hashes and dimmed text meet AA contrast in both themes.
- **Graph column** fits the lanes in use, up to a maximum set by dragging its splitter.
- **Refs column** starts wider (260px), so most branch names fit.
- **Add project dialog** restyled to match Settings: click a repo to select it, then add it from
  the footer ("Go to tab" if it's already open). Recent projects show "Open" instead of a dot.

### Fixed

- A shortcut description that wraps in Settings now lines up with its keys.
- Tab no longer leaves the Settings and Add project dialogs for the page behind them.

## [1.1.0] - 2026-12-29

### Added

- **Automatic theme.** Settings → Theme can follow the system or a schedule (light 08:00–18:00 by
  default). Switching by hand turns it off, with Undo.

### Changed

- **Settings dialog.** Now split into sections, with a live preview of the commit graph and a day
  bar for the light hours.
- **Buttons and fields** use the app font everywhere, and button text is slightly larger.
- **Tab widths.** Long repo names are shortened in the middle, and tabs shrink, then scroll, when
  the window runs out of room.

## [1.0.0] - 2026-12-10

First stable release: the CLI and config file format are now covered by semver.

### Added

- **Force push.** When your branch has diverged from its upstream, the Push button offers
  "Force push with lease" (refuses if the remote moved since you last fetched) and a plain
  "Force push", both behind a confirmation.
- **Merge conflict preview.** Merging checks for conflicts first and asks before starting a
  merge that would stop on them.
- A support link in the Settings dialog footer.

### Fixed

- Checking out a local branch that has diverged from its upstream no longer prompts to reset it.
- A corrupt `config.json` is moved to `config.json.bak` instead of being silently replaced,
  and the config is now written atomically.

### Changed

- Branch chip tooltips show just the branch name.

## [0.15.0] - 2026-11-04

### Added

- **Open in editor.** A toolbar button beside the GitHub link opens the repo in your
  editor. Defaults to VS Code (`code`); set any other command in Settings → Editor command.

## [0.14.0] - 2026-10-21

### Added

- **Worktrees.** A repo with linked worktrees gets a panel beside the graph listing each
  one with its branch and a live count of changed files. Click a row to open it as its own
  `⎇` tab. The panel resizes, collapses to a rail showing the count, and deletes a worktree
  from the trash icon on hover, after confirming (its branch stays).
- A branch checked out in another worktree carries a `⎇` marker on its chip. Checking it
  out offers to open that worktree's tab instead, before anything is stashed.

### Fixed

- Tabs for linked worktrees refresh on their own after commits, checkouts and stashes made
  outside megit. Only file edits used to show up.
- A worktree tab whose folder was deleted shows "Worktree removed" and stays open until
  you close it.

## [0.13.0] - 2026-10-09

### Added

- The recent-projects list in the add-repo dialog is keyboard-driven: ↑/↓ move through
  the filtered list, Enter opens the highlighted repo.

## [0.12.2] - 2026-09-22

### Fixed

- Checking out a branch that is only ahead of its remote no longer offers to reset it.
  Unpushed commits were treated as a divergence, and confirming the prompt discarded them.
- Double-clicking a remote chip (`origin/main`) now offers to reset the local branch to it.
  It used to check out the local branch and leave it where it was.

## [0.12.1] - 2026-09-16

### Changed

- The bundled client is built on React 19.3 and Vite 8.3. React is inlined into
  `dist/`, so the upgrade ships — and costs 8.6 KB gzip on the first-load chunk.

## [0.12.0] - 2026-09-12

### Added

- **Commits per load** in Settings: 100 to 1000 rows per graph request. The note beside it
  spells out that search matches only the commits already loaded — "Search all history"
  reaches past them.
- The settings dialog's reference table now lists the mouse gestures too: double-click a
  branch chip to check it out, right-click a commit, chip, stash or WIP row for its actions.

### Changed

- Repository paths print `~/` for your home directory in the header bar, the tab tooltips
  and the repo picker. The full path stays in the tooltip.
- The graph loads 150 commits per request instead of 200, for a quicker first paint; the
  size is a setting now, so it can go back up.
- Diff view in Settings is a segmented Unified | Split control, matching the one in the
  diff toolbar.

## [0.11.1] - 2026-09-08

### Changed

- Author avatar lookups no longer read a `gh` CLI token. They were anonymous
  already whenever `gh` was absent, and the on-disk cache means one request per
  author, so the 60 req/h unauthenticated limit is not a constraint — while
  reading a credential before an outbound request is a pattern worth not having.
- `SECURITY.md` now ships in the published package, so its threat model and
  dependency-alert triage travel with the tarball an auditor actually reads.
- Every external host megit contacts is named in a header comment in the two
  files that contact them (`server/avatars.ts`, `src/avatar.ts`).

## [0.11.0] - 2026-09-04

### Added

- Recent projects in the repo picker now show the repo's own favicon — read from
  the icon its entry html declares, or the usual `favicon.*` locations — falling
  back to a colored initial chip when the repo ships none.

## [0.10.0] - 2026-09-03

### Added

- A **Settings** dialog in a cog button at the end of the tab bar: font, app zoom, theme,
  default diff view, an author avatars toggle (stops GitHub/Gravatar lookups when off),
  and a shortcut reference.

### Changed

- The version tag moved from the right end of the tab bar to beside the logo, making room
  for the new settings cog.

## [0.9.0] - 2026-08-28

### Changed

- Returning to the megit browser tab runs a full refresh — spinner and remote fetch, at most
  once every 10 seconds. A background tab can have its event stream throttled or dropped, so
  waiting for a change event was not enough.
- `megit start` now restarts a server that is already running instead of reporting
  "already running", so an upgraded version actually takes effect. It also replaces a
  server running on another port rather than refusing to start.

## [0.8.0] - 2026-08-20

### Added

- An **Amend last commit** checkbox in the commit composer folds staged changes into the
  tip and prefills its message. Refuses mid-merge or on a detached HEAD, and asks again
  before rewriting a commit a remote already has.

### Fixed

- Toolbar actions are disabled while an operation is in flight, so a second click can't
  fire a git command on top of the running one.

## [0.7.0] - 2026-08-19

### Added

- A search box filters the recent-repositories list in the picker. It matches the full
  path, not just the folder name, so two checkouts of the same repo stay distinguishable.

### Changed

- The recent-repositories list keeps 12 entries instead of 10.

## [0.6.0] - 2026-08-16

### Added

- `megit start` runs the server in the background and `megit stop` shuts it down, so the
  terminal that launched megit can be closed. Output goes to `~/.config/megit/megit.log`.

### Removed

- The `[repo-path]` argument is gone — open repositories from the picker in the app.

## [0.5.2] - 2026-08-12

### Fixed

- Ubuntu Mono is bundled instead of fetched from Google Fonts. Every page load used to
  hand your IP and User-Agent to a third party, and the UI fell back to a system font
  when offline — neither matched what the README promised.

### Changed

- README now states that avatar lookups reach `api.github.com` (with your `gh` token,
  when present) as well as Gravatar. That was already true and undocumented.

## [0.5.1] - 2026-08-10

### Changed

- Express is gone; routing and static serving are now ~150 lines on `node:http`. A megit install
  pulls 3 packages instead of 70, and the server starts in about half the time.
- The `postinstall` script is gone. node-pty's `spawn-helper` is made executable on the first
  terminal you open instead, so installing megit runs no scripts of its own.

## [0.5.0] - 2026-08-08

### Added

- Merge conflict resolution. A conflicted merge, rebase, cherry-pick or revert shows a banner
  with Abort and Continue; conflicted files open a per-block picker (Use ours / theirs / both /
  Reset) instead of a diff, and hand-fixed files take Mark resolved. Stash-pop conflicts get the
  picker but no banner — git leaves no state to detect and has no `--continue`.
- Rendered/Source toggle on `.svg` diffs, so a changed `viewBox`, `id` or `stroke-width` is
  reviewable as text. Sticky across files; raster images stay excluded.

### Changed

- The add-repo dialog is two panes: recent repositories on the left, directory browser on the
  right.

### Fixed

- "Stage all" and "Discard all" skip unmerged paths. `git add -A` staged conflict markers, and
`git restore --worktree -- .` failed on paths with no stage-0 entry, killing the whole batch.

## [0.4.1] - 2026-08-05

### Fixed

- <kbd>Esc</kbd> closes the add-repo dialog. The dialog had no keyboard dismissal at all, so the only way out was the ✕ or a click on the backdrop.

## [0.4.0] - 2026-08-05

### Added

- The add-repo dialog lists up to 10 recent repositories. Ones already open are marked and
  clicking them switches to that tab; closing a tab keeps the repo in the list.

### Changed

- "Discard all" discards only unstaged changes — tracked files go back to their staged content,
  untracked files are deleted, staged work survives. It previously reset both sides to HEAD,
  throwing away the hunk you had just staged to protect.

### Fixed

- The search bar (<kbd>⌘F</kbd>) no longer slides sideways when the commit panel opens. It was
  centred on `.graph-pane`, which shrinks with the panel; it is now pinned to the subject column.

## [0.3.0] - 2026-08-01

### Added

- Split terminal panes: <kbd>⌘D</kbd> divides the terminal into up to four side-by-side shells,
  each its own PTY and scrollback, remembered per repository. The four-pane cap is enforced
  server-side — the WebSocket spawns login shells, so an unbounded pane index would be an
  unbounded shell factory.

### Changed

- The package now requires Node ≥ 22 instead of ≥ 24, so `npx megit-app` no longer warns
EBADENGINE on Node 22 or 23. Node 24 was only needed to run `server/*.ts` in development.

### Fixed

- A stash newer than every commit no longer sinks to its base commit's row. The guard that
  snaps a stash down to its base fired on any busy history — it now keeps the chronological row
  whenever the clear lane fits inside the width the graph already draws.

## [0.2.0] - 2026-07-30

### Added

- Merge and Rebase in the right-click menu of a remote branch chip, not only a local one. The
  actions address the branch by its full remote-tracking ref, so a diverged origin/main can
  never resolve to the local main.
- A build badge in the tab bar: [DEV] under the Vite dev server, the package version in a
  production build. Baked in at build time, so it costs no request.

### Fixed

- Refresh (⟳ and <kbd>r</kbd>) fetches from the remote before re-reading the repository, so
  commits pushed by someone else and the Pull/Push counts no longer stay stale. Auto-refresh and
  initial tab load remain local-only; a failed fetch is ignored.
- Ref chips are ordered branches-first, tags-last, instead of git's listing order.
- The tab close button is a real 18×18 target with a hover ring and a Close <repo> label for
  screen readers; its cross is an SVG, since a × glyph centres on its line box, not its ink.

## [0.1.0] - 2026-07-28

First public release.

### Graph

- Commit graph with per-branch lanes and colours, greedy top-down lane assignment, and reserved leftmost lanes so WIP and stash connectors get straight runs into HEAD
- The checked-out branch's path is drawn thicker and highlighted
- Merge edges bulge around the lanes they cross rather than cutting through them
- Commits page in 200 at a time, loading more on demand
- Stash entries render as their own rows, dot-connected to the commit they were taken from
- Sticky WIP row at the top of the list whenever the worktree is dirty
- Resizable ref / graph / message columns, with widths persisted
- Gravatar avatars with initials fallback

### Diffs

- Unified and split (side-by-side) views
- Syntax highlighting and word-level intra-line highlighting
- Collapsed context expandable a hunk at a time
- Per-file "Viewed" checkbox
- Merge commits diff against their first parent
- Images diff visually instead of as binary noise
- Untracked files diff via `git diff --no-index`

### Search

- <kbd>⌘F</kbd> find bar filtering the loaded rows as you type, matching commit message, author name, email, hash prefix, or ref name — no request, and immune to going stale across a background refresh
- <kbd>Enter</kbd> / <kbd>Shift+Enter</kbd> step through matches, wrapping at both ends
- Full-history search on demand: three `git log` passes (message, author, hash) unioned into one date-ordered list, capped at 500 results, with the query treated as a literal so a typed ( or . is not a regex
- A match below the loaded window pulls the graph down to it

### Working tree

- Stage, unstage, and discard individual files
- Commit message composer with staged / unstaged sections and counts
- Amend the last commit's message
- Non-ASCII paths handled correctly (`core.quotePath=false`, NUL-delimited output)

### Git operations

- Toolbar: pull (fast-forward only), push, create branch, stash all, pop latest stash, undo last commit (soft reset)
- Ref chips: checkout, create branch here, rename, delete, set upstream, merge, rebase, delete tag, copy name, copy GitHub link
- Commit rows: checkout, cherry-pick, revert, reset (soft / mixed / hard), copy hash, copy GitHub link
- Checkout auto-stashes a dirty worktree first
- Destructive actions are marked, and hidden where they would be meaningless

### Shell

- Full PTY terminal (xterm.js + node-pty) opened in the active repository, lazy-loaded so it costs nothing until used
- Sessions survive panel hides and tab switches, with a replay buffer on reattach

### App

- Multiple repositories in draggable tabs
- Light and dark themes
- Auto-refresh: the server watches each open repo (`fs.watch`, filtered and debounced) and pushes updates over SSE
- Keyboard navigation through rows, plus shortcuts for refresh, terminal, theme, and commit
- Toast notifications for errors

### Security

- Server binds 127.0.0.1 only
- Host header pinned to loopback names, closing DNS-rebinding access
- WebSocket Origin checked before handing out a PTY
- Repositories are only reachable once registered in `~/.config/megit/config.json`
- Client-supplied revs whitelisted rather than escaped, so a leading-dash rev cannot smuggle in a git option
- Git invocations cannot block on credential prompts

### Platforms

- macOS (arm64, x64): full support, and the only platform verified by hand
- Windows (arm64, x64): builds and runs, but untested on real hardware — recursive `fs.watch` crashes the test worker there, so auto-refresh is not covered by CI
- Linux: everything except the terminal — node-pty is an optionalDependency with no Linux prebuild, and the terminal button is hidden when it is unavailable

[Unreleased]: https://github.com/vuongvu1/megit/compare/v1.5.0...HEAD
[1.5.0]: https://github.com/vuongvu1/megit/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/vuongvu1/megit/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/vuongvu1/megit/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/vuongvu1/megit/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/vuongvu1/megit/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/vuongvu1/megit/compare/v0.15.0...v1.0.0
[0.15.0]: https://github.com/vuongvu1/megit/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/vuongvu1/megit/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/vuongvu1/megit/compare/v0.12.2...v0.13.0
[0.12.2]: https://github.com/vuongvu1/megit/compare/v0.12.1...v0.12.2
[0.12.1]: https://github.com/vuongvu1/megit/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/vuongvu1/megit/compare/v0.11.1...v0.12.0
[0.11.1]: https://github.com/vuongvu1/megit/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/vuongvu1/megit/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/vuongvu1/megit/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/vuongvu1/megit/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/vuongvu1/megit/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/vuongvu1/megit/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/vuongvu1/megit/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/vuongvu1/megit/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/vuongvu1/megit/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/vuongvu1/megit/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/vuongvu1/megit/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/vuongvu1/megit/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/vuongvu1/megit/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/vuongvu1/megit/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/vuongvu1/megit/releases/tag/v0.1.0