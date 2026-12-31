# Architecture

Two halves that share nothing but the shape of the JSON crossing `/api`.

```
browser                          node
─────────────────────────        ─────────────────────────────────────
src/                             server/
  App.tsx      tabs, config        index.ts   all routes, execFile('git')
  RepoView.tsx fetch, SSE, paging  parse.ts   git output → JSON
  GraphView.tsx dumb renderer      watch.ts   fs.watch → debounce → SSE
  lanes.ts     ← the graph         term.ts    PTY over WebSocket
  search.ts    client-first find   config.ts  ~/.config/megit/config.json
  DiffView.tsx diff2html + hljs    avatars.ts GitHub avatar lookup
                                   http.ts    routing, bodies, static files
                                   worktrees.ts worktree list + watch set
```

There is no ORM, no state library, and no shared model layer. The server produces plain JSON; the client owns all presentation.

## Server

**Plain `node:http`, no bundling and no web framework.** `http.ts` is a ~150-line stand-in for the slice of Express this server used — exact-path routing, JSON bodies, static files with an ETag, and an SPA fallback that never swallows an unknown `/api` path. Express did the same job, but it pulled 67 transitive packages into every install, most of them one-function modules untouched for years; on a tool people point at their own repositories that install surface costs more than the framework was worth. `index.ts` defines every route and shells out to `git` through an `execFile` helper with a 50 MB buffer. In development Node runs the TypeScript directly via native type-stripping; `pnpm build:server` compiles it to `dist-server/` only for publishing, because Node refuses to strip types under `node_modules`.

**Every repo-scoped route passes through `repoGuard`**, which rejects any path not registered in `~/.config/megit/config.json`. See [SECURITY.md](../SECURITY.md) for why that, the `Host` pin, and the rev allow-list exist.

**`parse.ts` turns git output into JSON.** `git log` runs with a unit-separator-delimited format (`LOG_FORMAT`, `%x1f` between fields and `%x1e` between records) rather than anything human-readable, so commit subjects containing newlines or tabs can't corrupt a record boundary. `git status --porcelain` is read NUL-delimited with `core.quotePath=false`, which is what makes non-ASCII paths work.

Graph queries use `--date-order`, deliberately not `--topo-order`: topological order groups each branch's commits together, which reads as a tidy list but destroys the interleaving that makes parallel branches legible as lanes.

**`watch.ts` drives auto-refresh.** One `fs.watch` per open repository, filtered by `isRelevant`, fed into a trailing debouncer with a max-wait cap (400 ms quiet flush, 2 s under sustained churn — a long install or a big rebase still updates twice a second rather than never). Changes are pushed to the browser over SSE at `/api/events`, with a 30 s `: ping` comment to keep intermediaries from closing an idle stream.

**Worktrees extend the watch set, not the protocol.** `worktrees.ts`'s `watchRepo` wraps `subscribe()` and sends two SSE message kinds: `data: changed` (the viewed repo, or — for a linked worktree — the common git dir, since a commit there lands in the common dir rather than in the worktree) and `data: worktrees` (a sibling worktree changed). Siblings are reconciled after each `changed` fire, because `git worktree add/remove` touches the common dir; a worktree nested inside a watched root (`.claude/worktrees/*` inside the repo, or the viewed worktree inside a sibling main checkout) is on that root's ignore list (`setIgnored`, re-applied on every reconcile, for the repo and each sibling alike) and is counted only by its own watcher — so an edit in it fires once, from the watcher that owns it. Filenames are normalised to `/` before the ignore and relevance checks, since Windows reports backslashes. A `worktrees` message refetches only `/api/worktrees`, never `/api/graph`, so editing a file in another worktree costs one `git status` per worktree and no graph re-layout.

**`/api/worktrees` returns `{worktrees}`** — path, branch (or detached), head, `changed` count, `current`. A single-worktree repo costs one `git worktree list` and returns `[]`; the strip only renders when there is more than one. Paths are git's resolved paths, so compare with `current` (and realpath on the server), never against registered strings. `/api/config` also carries `linked`: the registered paths that are linked worktrees, so the tab bar can badge them without a request per tab. Checkout and branch delete consult `heldBy` first and refuse before stashing anything: checkout answers `{heldBy: path}` (the client offers to open that tab), delete answers 409. `POST /api/worktrees {path, force}` runs `git worktree remove`, with `path` allow-listed against `git worktree list` minus the main worktree.

**Only a manual refresh touches the network.** `/api/graph` and `/api/status` read local git, which cannot see upstream commits until something fetches — so Pull was once the only button that surfaced them. The ⟳ button and <kbd>r</kbd> now POST `{action:'fetch'}` to `/api/branch` and re-enter `refresh` for the local read; a failed fetch is swallowed so the read still lands. Everything else stays local-only on purpose: SSE refetches fire every 400 ms–2 s, and RepoView remounts per tab switch, so neither may cost a round-trip.

**`/api/graph` pages.** 200 commits per request by default, clamped to 5000 — an uncapped limit turns one request into the entire history (4.2 MB / 380 ms on a 14.8k-commit repo), and 5000 rows is already far past where the DOM gives out.

**`/api/search` is the one expensive route.** git ANDs its commit-limiting options, so "message OR author OR hash" cannot be one invocation — it is three `git log` runs unioned by `mergeMatches`, sorted date-descending and capped at 500. `-F` keeps a typed `(` or `.` literal instead of a regex; `--max-count=501` lets the server tell "exactly 500" from "more than 500" so the UI can show a truncation marker. It only runs when the user explicitly asks for full-history search.

**`term.ts` is the only native dependency.** node-pty loads through a dynamic `import()` on first attach, so it costs nothing until a terminal is opened, and `hasPty()` answers "is it installed?" via `require.resolve` without loading the binding — that keeps `/api/config` cheap and lets Linux, which has no prebuild, degrade to hiding the button. Sessions are keyed by `(repo, pane)` via `termKey`, which is also where the four-pane cap is enforced: the upgrade handler destroys the socket for any pane index it rejects, so the client's cap is a UI convenience, not the security boundary.

## Client

**`RepoView.tsx` owns data.** Fetching, the SSE subscription, and paging state, per tab. It gates `setState` behind fingerprint comparison so an SSE tick that changes nothing doesn't re-render the graph; new data flows should keep that pattern.

**`lanes.ts` is the heart, and it is pure.** `layout()` does greedy top-down lane assignment over the commit list, with a reservation mechanism (`reserve`/`nRes`) that pins the leftmost lanes so WIP and stash connectors get straight runs into HEAD instead of weaving through traffic. `activeTrail()` marks the checked-out branch's path for thick rendering. `stashSlot()`/`freeLane()` place stash rows.

It has no DOM dependency and is unit-tested in isolation. **`GraphView.tsx` is a dumb renderer of the `LaneRow`s it emits** — SVG paths, ref chips, avatars, the sticky WIP row. Graph behaviour changes belong in `lanes.ts` and its tests first.

**Search is client-first.** `matchLocal` filters the already-loaded commits inside a `useMemo`, so the default path costs no request and cannot go stale when SSE refreshes underneath it. `SearchBar.tsx` renders as a docked row between the toolbar and the panes, outside `.graphview` — GraphView's arrow-key handler only fires for `document.body` or targets inside `.graphview`, and that placement is what keeps ↑/↓ working as text-cursor movement while the input is focused. Reaching a match below the loaded window re-fetches with a doubling `limit`, because `lanes.ts` lays out top-down and row N needs rows 0..N-1.

**Theming is CSS variables** behind `data-theme` on the root element, with the two highlight.js stylesheets swapped in a single managed `<style>` (they target the same `.hljs-*` classes, so they cannot both be static-imported). That `<style>` belongs to `DiffView.tsx`, the only renderer of `.hljs-*`, so the sheets ride in the lazy diff chunk. That chunk uses diff2html's `-slim` UI: 51 common languages instead of all of highlight.js. Anything else renders as plain text. The stored setting is a *mode* (light, dark, system, schedule); `theme.ts` resolves it to light or dark and notifies only when that result changes. Schedule arms one timer for the next boundary, and the clock is rechecked on focus because timers stall during sleep. Toggling by hand replaces an automatic mode with a fixed one and offers Undo. **Palettes** sit on top: each side (dark, light) has its own pick, and `theme.ts` puts the current side's on the root as `data-palette`, which selects a `:root[data-palette=…]` block of the same colour variables; the default palette sets no attribute. Listeners fire on a palette change too, since the terminal reads its colours from those variables. Every colour that differs by theme goes through a variable — `themeTokens.test.ts` fails on a literal in a rule, or on a palette block missing a variable.

**Settings follow the same store shape as `theme.ts`, split across two files because vitest has no jsdom.** The suite runs in vitest's default node environment, so any module a test imports must not touch `document` or `localStorage`. `settings.ts` is the pure half — types, defaults, zoom clamping, corrupt-JSON/partial-object fallback, and the CSS font-stack builder — and is unit-tested directly. `settingsStore.ts` is the DOM half: it owns the `megit-settings` localStorage key and, like `theme.ts`, calls `apply()` at module import, before React mounts, so zoom and font are already correct on the first paint and the window never reflows on load. That timing is also why settings are localStorage rather than a server round-trip — a `fetch` before first paint would put a visible reflow on every load.

**The settings preview is the real graph.** `SettingsDialog.tsx` runs three made-up commits through `layout()` and draws them with `GraphView`'s own `GraphCell`, colours and chip classes, so it can't drift from what it previews. It never reads the text size or font: both apply to the whole page, dialog included. That is also why the dialog's narrow layout is a container query, which reacts to a large text size as well as a narrow window.

**Text scaling is `:root { zoom }`, not a rem sweep.** `styles.css` has dozens of hardcoded px sizes, and the graph row height is duplicated three ways — `GraphView.tsx`'s `ROW = 28`, `.row { height: 28px }`, and `contain-intrinsic-size: auto 28px`. `zoom` scales CSS pixels uniformly, so all three stay in agreement with no coordination between them; that is the load-bearing reason the settings feature never touches the graph's geometry (`lanes.ts`, or the row layout in `GraphView.tsx`). One trap it creates: `.dialog`'s `max-height` is a percentage of the viewport its modal `<dialog>` is fixed to, not `vh` — `vh` is resolved before `:root`'s zoom is applied and then gets scaled by it too, so a `vh` cap would overflow the viewport at high zoom.

## The pure modules

Client: `lanes.ts`, `search.ts`, `rowNav.ts`, `branchMenu.ts`, `commitMenu.ts`, `settings.ts`, `shortcuts.ts`, `toolbar.ts`, `conflict.ts`, `diffExpand.ts`, `diffMode.ts`, `paths.ts`, `tree.ts`, `wip.ts`. Server: `parse.ts`, `checkout.ts`, `operation.ts`, and the `watch.ts` debouncer. All are all testable without a DOM or a real repository, and carry most of the test suite. Logic that can live in one of them should.
