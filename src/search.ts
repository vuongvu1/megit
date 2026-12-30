import type { Commit } from '../server/parse.ts'

// Only the fields a local match reads. Narrower than Commit so callers and tests can
// build rows without inventing dates and parents.
export type SearchRow = Pick<Commit, 'hash' | 'author' | 'email' | 'refs' | 'subject'>

/**
 * The default search path: a filter over the rows already loaded in the graph.
 *
 * Free — no request, no debounce. Because RepoView derives it from `commits`, an SSE
 * refresh recomputes it, so a rebased-away hash can never go stale here.
 *
 * Returns the matching hashes in `commits` order, which is the graph's own order, so
 * "next match" always moves down the screen.
 *
 * Fields are OR'd, case-insensitive substring — except the hash, which is a prefix test:
 * `git log <prefix>` resolves prefixes, and a substring hit in the middle of a sha is a
 * coincidence, never something typed on purpose. Ref names are in because loaded rows
 * already carry them; the server route can't match them nearly as cheaply.
 *
 * An empty or whitespace-only query is not a search — it returns nothing rather than
 * everything, or opening the bar would select the top commit before anything is typed.
 */
export function matchLocal(commits: SearchRow[], q: string): string[] {
  const needle = q.trim().toLowerCase()
  if (!needle) return []
  const out: string[] = []
  for (const c of commits) {
    if (
      c.hash.startsWith(needle)
      || c.subject.toLowerCase().includes(needle)
      || c.author.toLowerCase().includes(needle)
      || c.email.toLowerCase().includes(needle)
      || c.refs.some(r => r.toLowerCase().includes(needle))
    ) out.push(c.hash)
  }
  return out
}

// Wraps, unlike rowNav's `step`, which clamps so a held arrow key stops instead of
// looping. A find-bar is the opposite convention: match 4 of 4 → next → match 1.
export function stepMatch(len: number, cur: number, dir: 1 | -1): number {
  if (len === 0) return -1
  if (cur < 0) return dir === 1 ? 0 : len - 1
  return (cur + dir + len) % len
}

export type Scope = 'latest' | 'all'

/**
 * The bar's status line. Empty until something is typed, so opening the bar says
 * nothing; while an all-history search runs, the local hits stand in for "so far".
 */
export function searchStatus(q: string, cur: number, len: number, opts: { pending?: boolean; truncated?: boolean } = {}): string {
  if (!q.trim()) return ''
  if (opts.pending) return `Searching… ${len} so far`
  if (len === 0) return 'No matches'
  return `${Math.max(cur, 0) + 1} of ${len}${opts.truncated ? '+' : ''}`
}

/** [before, hit, after] around the first case-insensitive hit, or null. */
export function splitMatch(text: string, q: string): [string, string, string] | null {
  const needle = q.trim().toLowerCase()
  const k = needle ? text.toLowerCase().indexOf(needle) : -1
  return k < 0 ? null : [text.slice(0, k), text.slice(k, k + needle.length), text.slice(k + needle.length)]
}

/**
 * Why a matching row matched, when the row itself doesn't show it: subject, hash and
 * refs are on screen, author and email aren't. `deep` rows that explain themselves by
 * none of the loaded fields can only have hit the message body — `/api/search` greps
 * the whole message, and that's the one field a loaded row doesn't carry.
 */
export function matchReason(c: SearchRow, q: string, deep: boolean): string | null {
  const needle = q.trim().toLowerCase()
  if (!needle) return null
  if (c.subject.toLowerCase().includes(needle) || c.hash.startsWith(needle) || c.refs.some(r => r.toLowerCase().includes(needle))) return null
  if (c.author.toLowerCase().includes(needle)) return `author: ${c.author}`
  if (c.email.toLowerCase().includes(needle)) return `email: ${c.email}`
  return deep ? 'in message body' : null
}

/**
 * Runs `run` after `delay` ms. The returned cancel clears the timer, aborts the
 * request and silences its result, so a slow answer to an old query can never land
 * on top of a newer one. Made for a React effect: return it as the cleanup.
 */
export function startSearch<T>(run: (signal: AbortSignal) => Promise<T>, onDone: (r: T) => void, onError: (e: Error) => void, delay = 250): () => void {
  const ctl = new AbortController()
  const t = setTimeout(() => {
    run(ctl.signal).then(
      r => { if (!ctl.signal.aborted) onDone(r) },
      (e: Error) => { if (!ctl.signal.aborted) onError(e) },
    )
  }, delay)
  return () => { clearTimeout(t); ctl.abort() }
}
