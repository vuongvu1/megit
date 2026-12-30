import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// A Git work tree has a .git directory or, in a linked worktree or a submodule, a
// .git file pointing at the real one. existsSync takes either, and is one access()
// per folder: on 2,000 folders it lists in ~4 ms, where checking that a .git file
// starts "gitdir: " (a stat plus an open per hit) took ~21 ms. A stray .git file
// that isn't a pointer is rare enough to accept as a false positive: adding it is
// still refused by POST /api/repos, which asks git itself.
export const isRepoDir = (dir: string) => existsSync(join(dir, '.git'))

export type DirEntry = { name: string; path: string; isRepo: boolean }

// Broken, looping (ELOOP) or unreadable links are simply left out.
const linksToDir = (p: string) => {
  try { return statSync(p).isDirectory() } catch { return false }
}

// The folders of `path` for the Add project browser, dotfolders left out. A symlink
// is listed when it points at a folder; only symlinks pay for the extra stat.
export function listDirs(path: string): DirEntry[] {
  return readdirSync(path, { withFileTypes: true })
    .filter(e => !e.name.startsWith('.') && (e.isDirectory()
      || (e.isSymbolicLink() && linksToDir(join(path, e.name)))))
    .map(e => {
      const p = join(path, e.name)
      return { name: e.name, path: p, isRepo: isRepoDir(p) }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
