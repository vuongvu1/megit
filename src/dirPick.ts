// The Add project dialog's rules, pure and DOM-free so vitest runs them in node.
import { tilde } from './paths'

export type Footer = { target: string | null; label: 'Add project' | 'Go to tab'; hint: string }

// What the footer button acts on, and what it says. A selected repo wins; with none
// selected, a current folder that is itself a repo can be added. A repo already in
// a tab switches to it instead of being added again.
export function addFooter(ctx: {
  selected: string | null
  dir: { path: string; isRepo: boolean; empty: boolean }
  open: string[]
  home: string
  error?: string
}): Footer {
  const { selected, dir, open, home, error } = ctx
  const target = selected ?? (dir.isRepo ? dir.path : null)
  return {
    target,
    label: target && open.includes(target) ? 'Go to tab' : 'Add project',
    hint: error || (target ? tilde(target, home)
      : dir.empty ? 'This folder is empty.' : 'Choose a Git repository to add.'),
  }
}

// The clickable path: ~ and each folder below it, or the filesystem root and each
// folder below that when the path isn't under home. A Windows path keeps its drive.
export function crumbs(path: string, home: string): { name: string; path: string }[] {
  const sep = path.includes('\\') && !path.includes('/') ? '\\' : '/'
  const underHome = !!home && (path === home || path.startsWith(home + sep))
  const start = underHome ? home : sep === '/' ? '/' : path.slice(0, path.indexOf('\\') + 1)
  const out = [{ name: underHome ? '~' : start, path: start }]
  let cur = start
  for (const seg of path.slice(start.length).split(sep).filter(Boolean)) {
    cur = cur.endsWith(sep) ? cur + seg : cur + sep + seg
    out.push({ name: seg, path: cur })
  }
  return out
}
