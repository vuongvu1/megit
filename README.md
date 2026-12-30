# <img src="public/logo.svg" width="28"/> megit

[![npm](https://img.shields.io/npm/v/megit-app?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/megit-app) [![CI](https://img.shields.io/github/actions/workflow/status/vuongvu1/megit/ci.yml?branch=main&logo=github&label=CI)](https://github.com/vuongvu1/megit/actions/workflows/ci.yml) [![downloads](https://img.shields.io/npm/dm/megit-app?color=0A7EA4)](https://www.npmjs.com/package/megit-app) [![unpacked size](https://img.shields.io/npm/unpacked-size/megit-app?color=0A7EA4)](https://www.npmjs.com/package/megit-app?activeTab=code) [![license](https://img.shields.io/npm/l/megit-app?color=0A7EA4)](LICENSE)

A git repository viewer that runs in your browser. Commit graph with real branch lanes, diffs including your uncommitted work, stashes, staging, search, and a shell — pointed at as many local repos as you like, each in its own tab.

It writes, too: stage/unstage/discard, commit and amend, branch and tag create/delete, stash push/pop/drop, checkout (with auto-stash when the worktree is dirty), plus revert, reset, cherry-pick, merge, rebase, pull and push.

![megit — commit graph with branch lanes, stash rows and the sticky WIP row](docs/graph-dark.png)

## Getting started

Requires Node ≥ 22. `ws` is its only runtime dependency, and it has no install scripts.

```bash
npx megit-app
```

That starts the server on port 3411 — set `PORT` to change that — and opens your browser at it. <kbd>Ctrl</kbd><kbd>C</kbd> stops it.

**To keep it running after you close the terminal:**

```bash
npx megit-app start
npx megit-app stop
```

`start` restarts a server that is already running, so a fresh version takes effect.

Or install it once with `npm i -g megit-app` and run `megit`, `megit start` and `megit stop` from anywhere; upgrade later with `npm i -g megit-app@latest`.

<sub>The package is `megit-app`; `megit` on npm is unrelated, so keep the `-app`. The installed command is still `megit`.</sub>

## Features

### Commit graph with lanes

Branches get their own colour and lane. The checked-out branch's path is drawn thicker so you can follow it at a glance, and merges bulge around the lanes they cross instead of cutting through them. Commits page in 150 at a time (adjustable in Settings) and load more as you scroll, so opening a repository never waits on the full history.

Ref chips sit in their own resizable column to the left — local branches, remotes, and tags. A local branch's chip shows how far it is ahead (↑) of and behind (↓) its upstream, as of the last fetch. The graph column and message column can be dragged to whatever widths suit the repo.

### Light and dark themes

Light, dark, follow the system, or switch on a schedule (Settings). Each side has its own palette: Nord, Catppuccin Mocha, Dracula, Tokyo Night, Gruvbox or Solarized for dark; Catppuccin Latte, Gruvbox or Solarized for light. The toolbar's theme button or <kbd>⌘</kbd><kbd>⇧</kbd><kbd>0</kbd> flips it; on a schedule, that lasts only until the next scheduled switch.

![the commit graph in all eleven looks: megit dark and light, Nord, Catppuccin Mocha, Dracula, Tokyo Night, Gruvbox Dark, Solarized Dark, Catppuccin Latte, Gruvbox Light and Solarized Light](docs/themes.png)

### Uncommitted work is part of the graph

A sticky WIP row sits at the top of the list whenever the worktree is dirty, connected into HEAD like any other node. Click it to stage, unstage, or discard individual files, write a message, and commit — staged and unstaged changes are separate collapsible sections with counts.

![the WIP row expanded into staged and unstaged sections with a commit composer](docs/wip-staging.png)

Stashes appear as their own rows, attached to the commit they were taken from with a dotted connector, and can be popped, deleted, or retitled in place.

### Worktrees

A worktree is a second checkout of the same repository in its own folder, on its own branch — how coding agents (Claude Code, T3 Code, Codex) work in parallel without touching your checkout. megit doesn't create them; it shows the ones your tools made.

![the worktree panel listing three worktrees with their changed-file counts, beside the graph](docs/worktrees.png)

A repository with linked worktrees gets a panel beside the graph listing each one with its branch and a live count of changed files. Click a row to open that worktree in its own purple `⎇` tab. A branch checked out in another worktree carries a `⎇` on its chip, and checking it out offers to open that tab instead of failing. Drag the panel's edge to resize it, collapse it to a rail that keeps the count, and use the trash icon on a row to delete that worktree (its branch stays).

To try it on any repository:

```bash
git worktree add ../myapp-login -b fix/login   # new folder, new branch
echo "// wip" >> ../myapp-login/src/app.ts     # the panel's count goes to 1
git worktree remove --force ../myapp-login     # or the trash icon in megit
```

### Diffs

Click a commit to see its changed files, then a file to see the diff. Syntax highlighting, word-level intra-line highlighting, collapsed context you can expand a hunk at a time, and a per-file "Viewed" checkbox.

**Unified:**

![unified diff with an expandable hunk gap](docs/diff-unified.png)

**Split**, side by side:

![split diff with word-level highlighting](docs/diff-side-by-side.png)

Merge commits diff against their first parent. Images diff visually rather than as binary noise. Untracked files diff too, via `git diff --no-index`.

### Commit detail

Author and committer are shown separately when they differ — including the dates, which is the bit most tools hide. The changed-file list toggles between a flat path list and a directory tree. The message of the checked-out commit (an amend) or of a stash (a retitle) can be edited in place.

![commit detail panel showing author, committer and changed files](docs/commit-detail.png)

### Search

<kbd>⌘</kbd><kbd>F</kbd> (or the magnifier in the toolbar) opens a find bar under the toolbar that filters the rows already loaded, as you type — matching commit message, author name, email, hash prefix, or ref name. That costs no request and can't go stale when the graph refreshes underneath you. <kbd>↵</kbd> and <kbd>⇧</kbd><kbd>↵</kbd> walk the matches, wrapping at the ends the way a find bar should, and <kbd>Esc</kbd> closes it. Hits are highlighted in each row; a commit that matched on something its row doesn't show, like the author, says so.

![the find bar docked under the toolbar, with "renderer" highlighted in four commits, the first selected, and a "1 of 4" counter](docs/search.png)

If what you want is further back than the rows you've loaded, switch the bar from **Latest N** to **All history**: the same query becomes a full-history `git log` search over the whole message, body included. Because git ANDs its commit-limiting options, "message OR author OR hash" is three searches unioned into one date-ordered list, capped at 500 results — the counter shows `340+` when the cap truncated it. A match below the loaded window pulls the graph down to it.

### A real shell, in the repo

<kbd>⌘</kbd><kbd>J</kbd> opens a full PTY already `cd`'d into the active repository — your shell, your prompt, your aliases. It survives panel hides and tab switches, and <kbd>⌘</kbd><kbd>K</kbd> clears it. xterm.js is lazy-loaded, so it costs nothing until you open it.

![terminal panel open below the graph, running git log](docs/terminal.png)

### Git operations

megit started as a viewer, but the common operations are here:

- **Toolbar** — pull (fast-forward only), push ("Publish branch" when there's no upstream yet; force push, with or without lease, once the branch has diverged), create branch, stash all, pop latest stash, undo last commit (soft reset, keeps changes staged), open the repo in your editor
- **Ref chips** — checkout, pull, push, create branch here, rename, delete, set upstream, merge, rebase, delete tag, copy name, copy GitHub link
- **Commit rows** — checkout, cherry-pick, revert, create branch or tag here, reset (soft / mixed / hard), copy hash, copy GitHub link
- **Files** — stage, unstage, discard, commit, amend the last commit (message, staged changes, or both)

Checkout auto-stashes a dirty worktree first. Destructive items are marked as such and are hidden where they'd be meaningless.

When a merge, rebase, cherry-pick or revert stops on conflicts, a banner offers Continue and Abort, and each conflicted file opens in a resolver: pick ours, theirs or both per conflict block, or keep one side of a file that can't be merged line by line.

![a merge stopped on conflicts: the banner with Abort and Continue, and the resolver showing two conflict blocks in src/renderer.ts, each with Use ours, Use theirs and Use both](docs/conflict.png)

### Auto-refresh

The server watches each open repository (`fs.watch`, filtered and debounced) and pushes changes to the browser over SSE. Commit in your terminal and the graph updates within about a second.

Auto-refresh only ever reads local git, so commits pushed by someone else stay invisible until something fetches. <kbd>r</kbd> and the ⟳ button therefore fetch from the remote first, then refresh — that is the one path that surfaces new upstream commits and refreshes the Pull/Push badges. A fetch that fails (offline, no remote) is ignored and the local refresh still happens.

### Settings

The cog at the right end of the tab bar opens Settings:

- **Appearance** — theme (including its schedule), a dark and a light palette, text size in four steps from 80% to 140%, and font (bundled Ubuntu Mono, your system monospace, or your system UI face)
- **History** — author avatars (off stops the GitHub and Gravatar lookups megit otherwise makes per author) and how many commits each load fetches (100–1000, default 150)
- **Editor and diff** — the command the toolbar's editor button runs (default `code`) and the default diff view

**Keyboard and mouse** lists every shortcut below, and the two mouse gestures: double-click a branch chip to check it out, right-click a row for its actions.

### Keyboard

| Key                                                      | Action                             |
| -------------------------------------------------------- | ---------------------------------- |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd> | move through rows                  |
| <kbd>⌘</kbd><kbd>F</kbd>                                 | search commits                     |
| <kbd>↵</kbd> / <kbd>⇧</kbd><kbd>↵</kbd>                  | next / previous match              |
| <kbd>r</kbd>                                             | fetch from remote, then refresh    |
| <kbd>⌘</kbd><kbd>J</kbd>                                 | toggle terminal                    |
| <kbd>⌘</kbd><kbd>K</kbd>                                 | clear terminal                     |
| <kbd>⌘</kbd><kbd>D</kbd>                                 | split terminal pane                |
| <kbd>⌘</kbd><kbd>⇧</kbd><kbd>0</kbd>                     | toggle theme                       |
| <kbd>⌘</kbd><kbd>↵</kbd>                                 | commit                             |
| <kbd>Esc</kbd>                                           | close search or menu / cancel edit |

On Windows and Linux, <kbd>⌘</kbd> is <kbd>Ctrl</kbd> — except <kbd>⌘</kbd><kbd>K</kbd> and <kbd>⌘</kbd><kbd>D</kbd> in the terminal, which stay on the Meta key so <kbd>Ctrl</kbd><kbd>K</kbd> and <kbd>Ctrl</kbd><kbd>D</kbd> reach your shell.

## Platform support

| Platform             | Status                                             |
| -------------------- | -------------------------------------------------- |
| macOS (arm64, x64)   | full                                               |
| Windows (arm64, x64) | untested on real hardware; auto-refresh unverified |
| Linux                | everything except the built-in terminal            |

The terminal needs [node-pty](https://github.com/microsoft/node-pty), which ships prebuilt binaries for macOS and Windows only. It is an `optionalDependency`: on Linux the install either compiles it from source (needs python3 and a C++ toolchain) or skips it, and megit hides the terminal button. Nothing else is affected.

On Windows, the watcher integration tests crash the test worker outright, so they are skipped there and auto-refresh is not exercised by CI. Everything else in the suite runs. If you use megit on Windows, please report whether the graph updates on its own after a commit — that is the part we cannot currently verify.

## Configuration

The **+** in the tab bar opens Add project: browse to a folder or pick a recent one. The list of open and recent repositories lives in `~/.config/megit/config.json`. Repositories are only reachable through the API if they are registered there, so pointing megit at a repo is always an explicit act.

## Development

Requires Node ≥ 24 and pnpm — a development-only floor, since the server runs its TypeScript unbuilt (the published package ships compiled JS and only needs Node ≥ 22).

```bash
pnpm install
pnpm dev        # API on :4500 + Vite dev server on :4000
```

Production build:

```bash
pnpm build          # vite → dist/
pnpm build:server   # tsc → dist-server/  (only needed for publishing)
pnpm start          # serves dist/ + API on http://127.0.0.1:4500
```

Ports come from `PORT` (API, default 3411) and `UI_PORT` (Vite dev server, default 5173); the dev/start scripts pin 4500/4000.

In development the server runs its TypeScript directly via Node's native type-stripping — no build step. That does not work for a published package, because Node refuses to strip types under `node_modules`, so `pnpm build:server` compiles `server/` to `dist-server/` at publish time.

`scripts/make-test-repo.sh` generates `test-repo/` — a throwaway fixture with interleaved branches, merges, stashes and a dirty worktree, used for manual testing and for the screenshots above. `--worktrees` adds two linked worktrees with uncommitted work in `test-repo.worktrees/`.

[`docs/architecture.md`](docs/architecture.md) explains how the two halves fit together and why the graph layout lives in a pure module. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and the house rules; [SECURITY.md](SECURITY.md) has the threat model.

```bash
pnpm test           # vitest — parsers, lane layout, watcher, menus
pnpm exec tsc --noEmit    # typecheck
```

## License

MIT
