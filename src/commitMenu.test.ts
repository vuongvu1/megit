import { describe, it, expect, vi } from 'vitest'
import { commitMenu, headAncestors, type CommitCtx } from './commitMenu'

const ctx = (over: Partial<CommitCtx> = {}): CommitCtx =>
  ({ isHead: false, current: 'main', canLink: true, run: vi.fn(), ...over })

const labels = (c: CommitCtx) => commitMenu(c).map(i => i.label)

describe('commitMenu', () => {
  it('offers the full set on another commit while on a branch', () => {
    expect(labels(ctx())).toEqual([
      'Checkout this commit',
      'Cherry-pick onto main', 'Revert commit',
      'Create branch here…', 'Create tag here…',
      'Reset main here, keep changes', 'Reset main here, unstage changes', 'Reset main here, discard changes',
      'Copy commit sha', 'Copy GitHub link',
    ])
  })

  it('drops what is meaningless on the commit HEAD is already at, but keeps revert', () => {
    const items = labels(ctx({ isHead: true }))
    // revert stays: undoing the commit you just made is the common case
    expect(items).toEqual(['Revert commit', 'Create branch here…', 'Create tag here…', 'Copy commit sha', 'Copy GitHub link'])
    expect(items).not.toContain('Checkout this commit')
    expect(items).not.toContain('Cherry-pick onto main')
    expect(items.some(l => l.startsWith('Reset'))).toBe(false)
  })

  it('drops branch-relative actions on a detached HEAD', () => {
    const items = labels(ctx({ current: null }))
    expect(items).toEqual(['Checkout this commit', 'Create branch here…', 'Create tag here…', 'Copy commit sha', 'Copy GitHub link'])
  })

  it('hides the GitHub link without a GitHub origin', () => {
    expect(labels(ctx({ canLink: false }))).not.toContain('Copy GitHub link')
  })

  it('marks only the discarding reset as dangerous', () => {
    const danger = commitMenu(ctx()).filter(i => i.danger).map(i => i.label)
    expect(danger).toEqual(['Reset main here, discard changes'])
  })

  it('dispatches the action behind each label', () => {
    const c = ctx()
    commitMenu(c).find(i => i.label === 'Cherry-pick onto main')!.onClick()
    expect(c.run).toHaveBeenCalledWith('cherry-pick')
  })
})

describe('commitMenu ancestry', () => {
  it('drops cherry-pick for a commit already in HEAD, keeping revert', () => {
    const items = labels(ctx({ inHead: true }))
    expect(items).not.toContain('Cherry-pick onto main')
    expect(items).toContain('Revert commit')
  })

  it('drops revert for a commit known not to be in HEAD, keeping cherry-pick', () => {
    const items = labels(ctx({ inHead: false }))
    expect(items).not.toContain('Revert commit')
    expect(items).toContain('Cherry-pick onto main')
  })

  it('offers both when ancestry is unknown', () => {
    const items = labels(ctx({ inHead: undefined }))
    expect(items).toContain('Cherry-pick onto main')
    expect(items).toContain('Revert commit')
  })

  it('keeps the separator on the group when cherry-pick is gone', () => {
    const revert = commitMenu(ctx({ inHead: true })).find(i => i.label === 'Revert commit')!
    expect(revert.sep).toBe(true)
  })
})

describe('headAncestors', () => {
  // date order, children first:  m (merge of a, f) → a → base;  f → base;  side → base (not in HEAD)
  const c = (hash: string, ...parents: string[]) => ({ hash, parents })
  const commits = [c('side', 'base'), c('m', 'a', 'f'), c('f', 'base'), c('a', 'base'), c('base')]

  it('walks every parent from HEAD, both sides of a merge, HEAD included', () => {
    expect(headAncestors(commits, 1)).toEqual(new Set(['m', 'a', 'f', 'base']))
  })

  it('leaves out branches HEAD never merged', () => {
    expect(headAncestors(commits, 1)!.has('side')).toBe(false)
  })

  it('stops at parents that are not loaded instead of failing', () => {
    expect(headAncestors([c('h', 'unloaded')], 0)).toEqual(new Set(['h']))
  })

  it('is unknown (null) when HEAD is not among the loaded commits', () => {
    expect(headAncestors(commits, -1)).toBeNull()
  })
})
