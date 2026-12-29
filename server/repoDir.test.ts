import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isRepoDir, listDirs } from './repoDir.ts'

let root: string
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'megit-repodir-'))
  const dir = (name: string) => mkdirSync(join(root, name), { recursive: true })
  dir('repo/.git')                                                                  // ordinary repo
  dir('worktree'); writeFileSync(join(root, 'worktree/.git'), 'gitdir: /x/.git/worktrees/w\n') // linked worktree / submodule
  dir('plain/src')                                                                  // no .git at all
  dir('.hidden/.git')                                                               // dotfolders stay out
  writeFileSync(join(root, 'file.txt'), '')                                         // files stay out
  if (process.platform !== 'win32') {
    symlinkSync(join(root, 'repo'), join(root, 'linked-repo'))                      // symlink to a folder
    symlinkSync(join(root, 'file.txt'), join(root, 'linked-file'))                  // symlink to a file
    symlinkSync(join(root, 'missing'), join(root, 'dangling'))                      // broken symlink
    symlinkSync(join(root, 'loop'), join(root, 'loop'))                             // ELOOP
  }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('isRepoDir', () => {
  it('accepts a .git folder, and a .git file as in worktrees and submodules', () => {
    expect(isRepoDir(join(root, 'repo'))).toBe(true)
    expect(isRepoDir(join(root, 'worktree'))).toBe(true)
  })

  it('rejects a folder without .git, or one that does not exist', () => {
    expect(isRepoDir(join(root, 'plain'))).toBe(false)
    expect(isRepoDir(join(root, 'does-not-exist'))).toBe(false)
  })
})

describe('listDirs', () => {
  it('lists folders sorted, marks repos, skips files and dotfolders', () => {
    const dirs = listDirs(root)
    const names = dirs.map(d => d.name)
    expect(names).not.toContain('.hidden')
    expect(names).not.toContain('file.txt')
    expect(dirs.filter(d => d.isRepo).map(d => d.name).sort()).toEqual(
      process.platform === 'win32' ? ['repo', 'worktree'] : ['linked-repo', 'repo', 'worktree'],
    )
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })

  it.skipIf(process.platform === 'win32')('follows a symlink to a folder, drops links to files and broken ones', () => {
    const names = listDirs(root).map(d => d.name)
    expect(names).toContain('linked-repo')
    expect(names).not.toContain('linked-file')
    expect(names).not.toContain('dangling')
    expect(names).not.toContain('loop')
  })
})
