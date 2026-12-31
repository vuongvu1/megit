import { describe, it, expect, vi } from 'vitest'
import { branchMenu, chipRef, conflictPrompt, type RefChip } from './branchMenu'

const chip = (over: Partial<RefChip>): RefChip =>
  ({ name: 'feature', local: true, remote: false, tag: false, head: false, ...over })

const ctx = (over = {}) => ({ current: 'main', hasRemote: true, canLink: true, run: vi.fn(), ...over })

const labels = (...args: Parameters<typeof branchMenu>) => branchMenu(...args).map(i => i.label)

describe('branchMenu', () => {
  it('offers pull/push/upstream only on the checked-out branch', () => {
    expect(labels(chip({ name: 'main', head: true }), ctx())).toEqual([
      'Pull (fast-forward only)', 'Push', 'Set upstream…',
      'Create branch here…', 'Rename…',
      'Copy branch name', 'Copy GitHub link',
    ])
    expect(labels(chip({}), ctx())).not.toContain('Push')
  })

  it('never offers to delete or check out the checked-out branch', () => {
    const items = labels(chip({ name: 'main', head: true }), ctx())
    expect(items).not.toContain('Delete branch')
    expect(items).not.toContain('Checkout')
  })

  it('names both sides of merge and rebase', () => {
    expect(labels(chip({}), ctx())).toEqual([
      'Checkout', 'Merge feature into main', 'Rebase main onto feature',
      'Create branch here…', 'Rename…', 'Delete branch',
      'Copy branch name', 'Copy GitHub link',
    ])
  })

  it('drops merge/rebase on a detached HEAD', () => {
    expect(labels(chip({}), ctx({ current: null }))).not.toContain('Merge feature into null')
  })

  it('gives a remote-only chip no local-branch actions, but still merge/rebase', () => {
    const remote = chip({ local: false, remote: true, name: 'origin-only', remoteRef: 'origin/origin-only' })
    expect(labels(remote, ctx())).toEqual([
      'Checkout', 'Merge origin/origin-only into main', 'Rebase main onto origin/origin-only',
      'Copy remote branch name', 'Copy GitHub link',
    ])
  })

  it('merges a diverged remote by its full ref, never the like-named local branch', () => {
    const run = vi.fn()
    const remote = chip({ local: false, remote: true, name: 'main', remoteRef: 'origin/main' })
    expect(chipRef(remote)).toBe('origin/main')
    const items = branchMenu(remote, ctx({ current: 'main', run }))
    expect(items.map(i => i.label)).toContain('Merge origin/main into main')
    items.find(i => i.label === 'Rebase main onto origin/main')!.onClick()
    expect(run).toHaveBeenCalledWith('rebase')
  })

  it('gives a tag delete and copy actions, and none of the branch ones', () => {
    expect(labels(chip({ tag: true, name: 'v1.0' }), ctx()))
      .toEqual(['Delete tag', 'Copy tag name', 'Copy GitHub link'])
  })

  it('deletes a tag through deleteTag, never the branch delete', () => {
    const run = vi.fn()
    const items = branchMenu(chip({ tag: true, name: 'v1.0' }), ctx({ run }))
    items[0].onClick()
    expect(run).toHaveBeenCalledWith('deleteTag')
  })

  it('hides remote-dependent actions when the repo has none', () => {
    expect(labels(chip({ name: 'main', head: true }), ctx({ hasRemote: false, canLink: false })))
      .toEqual(['Create branch here…', 'Rename…', 'Copy branch name'])
  })

  it('dispatches the action behind each label', () => {
    const c = ctx()
    const items = branchMenu(chip({}), c)
    items.find(i => i.label === 'Delete branch')!.onClick()
    expect(c.run).toHaveBeenCalledWith('delete')
  })
})

describe('branchMenu ancestry', () => {
  it('drops merge and rebase for a branch already merged into HEAD', () => {
    const items = labels(chip({}), ctx({ merged: true }))
    expect(items.some(l => l.startsWith('Merge') || l.startsWith('Rebase'))).toBe(false)
    expect(items).toContain('Checkout')
  })

  it('offers them for an unmerged branch, and when unknown', () => {
    for (const merged of [false, undefined]) {
      const items = labels(chip({}), ctx({ merged }))
      expect(items).toContain('Merge feature into main')
      expect(items).toContain('Rebase main onto feature')
    }
  })
})

describe('conflictPrompt', () => {
  it('names every conflicted file for a merge', () => {
    const m = conflictPrompt('merge', 'origin/main', ['package.json', 'pnpm-lock.yaml'])
    expect(m).toMatch(/Merging origin\/main will conflict in 2 files/)
    expect(m).toContain('  package.json\n  pnpm-lock.yaml')
  })

  it('hedges a rebase, since it is only estimated from the tips', () => {
    expect(conflictPrompt('rebase', 'main', ['a.ts'])).toMatch(/likely to conflict in 1 file:/)
  })

  it('caps a long list', () => {
    const files = Array.from({ length: 14 }, (_, i) => `f${i}`)
    const m = conflictPrompt('merge', 'main', files)
    expect(m).toContain('  f9\n  …and 4 more')
    expect(m).not.toContain('f10')
  })
})
