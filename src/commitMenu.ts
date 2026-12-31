import type { MenuItem } from './ContextMenu'

export type CommitAction =
  | 'checkout' | 'cherry-pick' | 'revert'
  | 'branch' | 'tag'
  | 'reset-soft' | 'reset-mixed' | 'reset-hard'
  | 'copySha' | 'copyLink'

export type CommitCtx = {
  isHead: boolean // the commit HEAD already points at
  current: string | null // checked-out branch, null when detached
  canLink: boolean
  // reachable from HEAD (see headAncestors); undefined = unknown, offer everything
  inHead?: boolean
  run: (action: CommitAction) => void
}

// Every loaded commit reachable from HEAD, HEAD included. Exact for loaded commits,
// not an estimate: the graph is --date-order, which lists every descendant before its
// ancestor, so the whole path from HEAD down to any loaded ancestor is loaded too.
// null when HEAD itself isn't loaded (detached far back in history): unknown.
export function headAncestors(commits: { hash: string; parents: string[] }[], headIdx: number): Set<string> | null {
  if (headIdx < 0) return null
  const byHash = new Map(commits.map(c => [c.hash, c]))
  const seen = new Set<string>()
  const stack = [commits[headIdx].hash]
  while (stack.length) {
    const h = stack.pop()!
    if (seen.has(h)) continue
    const c = byHash.get(h)
    if (!c) continue // parent past the loaded page
    seen.add(h)
    stack.push(...c.parents)
  }
  return seen
}

// Branch-level actions live on the ref chips, so this stays commit-only — no
// second copy of rename/delete the way GitKraken's commit menu carries them.
export function commitMenu({ isHead, current, canLink, inHead, run }: CommitCtx): MenuItem[] {
  const items: MenuItem[] = []
  const add = (label: string, action: CommitAction, extra?: Partial<MenuItem>) =>
    items.push({ label, onClick: () => run(action), ...extra })

  if (!isHead) add('Checkout this commit', 'checkout')
  if (current) {
    // cherry-picking a commit onto itself is meaningless, but reverting HEAD is
    // the ordinary "undo the commit I just made", so it belongs on that row too.
    // Ancestry narrows it further. A commit already in HEAD can't be picked again,
    // and one that isn't in HEAD has nothing to revert.
    const start = items.length
    if (!isHead && inHead !== true) add(`Cherry-pick onto ${current}`, 'cherry-pick')
    if (inHead !== false) add('Revert commit', 'revert')
    if (start > 0 && items[start]) items[start].sep = true
  }

  add('Create branch here…', 'branch', { sep: items.length > 0 })
  add('Create tag here…', 'tag')

  // three flat entries rather than a submenu; the wording says what happens to the
  // working tree, which is the only part of --soft/--mixed/--hard anyone misremembers
  if (current && !isHead) {
    add(`Reset ${current} here, keep changes`, 'reset-soft', { sep: true })
    add(`Reset ${current} here, unstage changes`, 'reset-mixed')
    add(`Reset ${current} here, discard changes`, 'reset-hard', { danger: true })
  }

  add('Copy commit sha', 'copySha', { sep: true })
  if (canLink) add('Copy GitHub link', 'copyLink')
  return items
}
