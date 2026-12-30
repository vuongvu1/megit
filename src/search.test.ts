import { describe, it, expect, vi } from 'vitest'
import { matchLocal, stepMatch, searchStatus, splitMatch, matchReason, startSearch, type SearchRow } from './search'

const row = (over: Partial<SearchRow>): SearchRow =>
  ({ hash: 'aaaaaaa1', author: 'Ada', email: 'ada@x.dev', refs: [], subject: 'init', ...over })

const rows: SearchRow[] = [
  row({ hash: 'f1e2d3c', subject: 'Add Toast notifications' }),
  row({ hash: 'a9b8c7d', subject: 'fix lanes', author: 'Grace Hopper', email: 'grace@navy.mil' }),
  row({ hash: 'c0ffee1', subject: 'bump deps', refs: ['HEAD -> main', 'origin/main'] }),
]

describe('matchLocal', () => {
  it('matches the subject, case-insensitively', () => {
    expect(matchLocal(rows, 'toast')).toEqual(['f1e2d3c'])
    expect(matchLocal(rows, 'TOAST')).toEqual(['f1e2d3c'])
  })

  it('matches author name and email', () => {
    expect(matchLocal(rows, 'hopper')).toEqual(['a9b8c7d'])
    expect(matchLocal(rows, 'navy.mil')).toEqual(['a9b8c7d'])
  })

  it('matches ref names — loaded rows already carry them, so they are free', () => {
    expect(matchLocal(rows, 'origin/')).toEqual(['c0ffee1'])
  })

  it('matches a hash by prefix only, not substring', () => {
    expect(matchLocal(rows, 'c0ff')).toEqual(['c0ffee1'])
    expect(matchLocal(rows, '0ffee')).toEqual([])
  })

  it('returns hashes in commits order so "next" always moves down the screen', () => {
    expect(matchLocal(rows, 'a')).toEqual(['f1e2d3c', 'a9b8c7d', 'c0ffee1'])
  })

  it('treats an empty or whitespace query as no search at all', () => {
    expect(matchLocal(rows, '')).toEqual([])
    expect(matchLocal(rows, '   ')).toEqual([])
  })
})

describe('stepMatch', () => {
  it('wraps at both ends — a find-bar loops where the graph arrows clamp', () => {
    expect(stepMatch(4, 3, 1)).toBe(0)
    expect(stepMatch(4, 0, -1)).toBe(3)
  })

  it('steps normally in the middle', () => {
    expect(stepMatch(4, 1, 1)).toBe(2)
    expect(stepMatch(4, 2, -1)).toBe(1)
  })

  it('enters the list from either end when nothing is current yet', () => {
    expect(stepMatch(4, -1, 1)).toBe(0)
    expect(stepMatch(4, -1, -1)).toBe(3)
  })

  it('stays put on a single match and reports -1 on an empty list', () => {
    expect(stepMatch(1, 0, 1)).toBe(0)
    expect(stepMatch(0, -1, 1)).toBe(-1)
  })
})

describe('searchStatus', () => {
  it('is empty with no query, even with stale counts', () => {
    expect(searchStatus('', 0, 3)).toBe('')
    expect(searchStatus('   ', -1, 0)).toBe('')
  })

  it('counts from one when there are matches', () => {
    expect(searchStatus('fix', 2, 7)).toBe('3 of 7')
    expect(searchStatus('fix', 6, 7)).toBe('7 of 7')
  })

  it('says "No matches" otherwise', () => {
    expect(searchStatus('tooltpi', -1, 0)).toBe('No matches')
  })

  it('reports progress while an all-history search runs', () => {
    expect(searchStatus('fix', 0, 7, { pending: true })).toBe('Searching… 7 so far')
    expect(searchStatus('fix', -1, 0, { pending: true })).toBe('Searching… 0 so far')
  })

  it('marks a truncated server result', () => {
    expect(searchStatus('a', 0, 500, { truncated: true })).toBe('1 of 500+')
  })
})

describe('stepping through matches', () => {
  it('walks forward through every match and wraps, with the status following', () => {
    const seen: string[] = []
    let cur = -1
    for (let i = 0; i < 4; i++) {
      cur = stepMatch(3, cur, 1)
      seen.push(searchStatus('q', cur, 3))
    }
    expect(seen).toEqual(['1 of 3', '2 of 3', '3 of 3', '1 of 3'])
  })

  it('walks backward and wraps', () => {
    expect(searchStatus('q', stepMatch(3, 0, -1), 3)).toBe('3 of 3')
  })
})

describe('splitMatch', () => {
  it('splits around the first hit, keeping the original case', () => {
    expect(splitMatch('Fix Tooltip text', 'tooltip')).toEqual(['Fix ', 'Tooltip', ' text'])
  })

  it('returns null without a hit or a query', () => {
    expect(splitMatch('bump deps', 'lanes')).toBeNull()
    expect(splitMatch('bump deps', ' ')).toBeNull()
  })
})

describe('matchReason', () => {
  const c = row({ hash: 'abc1234', subject: 'fix lanes', author: 'Grace Hopper', email: 'grace@navy.mil', refs: ['main'] })

  it('says nothing when the row already shows the hit', () => {
    expect(matchReason(c, 'lanes', true)).toBeNull()
    expect(matchReason(c, 'abc1', true)).toBeNull()
    expect(matchReason(c, 'main', true)).toBeNull()
  })

  it('names the author or email when that is what matched', () => {
    expect(matchReason(c, 'hopper', false)).toBe('author: Grace Hopper')
    expect(matchReason(c, 'navy', false)).toBe('email: grace@navy.mil')
  })

  it('falls back to the message body only for all-history results', () => {
    expect(matchReason(c, 'regression', true)).toBe('in message body')
    expect(matchReason(c, 'regression', false)).toBeNull()
  })
})

describe('startSearch', () => {
  it('drops the answer to an outdated query', async () => {
    vi.useFakeTimers()
    try {
      const resolvers: ((v: string) => void)[] = []
      const run = () => new Promise<string>(res => { resolvers.push(res) })
      const done = vi.fn()
      const cancelOld = startSearch(run, done, () => {}, 250)
      await vi.advanceTimersByTimeAsync(250) // old request in flight
      cancelOld() // the query changed
      startSearch(run, done, () => {}, 250)
      await vi.advanceTimersByTimeAsync(250)
      resolvers[1]('new')
      resolvers[0]('old') // the slow, outdated answer lands last
      await vi.runAllTimersAsync()
      expect(done.mock.calls).toEqual([['new']])
    } finally {
      vi.useRealTimers()
    }
  })

  it('aborts the in-flight request and never starts a debounced one', async () => {
    vi.useFakeTimers()
    try {
      let signal: AbortSignal | undefined
      const run = vi.fn((s: AbortSignal) => { signal = s; return new Promise<never>(() => {}) })
      const cancelEarly = startSearch(run, () => {}, () => {}, 250)
      cancelEarly() // typed again before the debounce fired
      await vi.advanceTimersByTimeAsync(500)
      expect(run).not.toHaveBeenCalled()

      const cancel = startSearch(run, () => {}, () => {}, 250)
      await vi.advanceTimersByTimeAsync(250)
      cancel()
      expect(signal?.aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('silences the error from an aborted request', async () => {
    vi.useFakeTimers()
    try {
      const onError = vi.fn()
      const cancel = startSearch(s => new Promise((_, rej) => s.addEventListener('abort', () => rej(new Error('aborted')))), () => {}, onError, 0)
      await vi.advanceTimersByTimeAsync(0)
      cancel()
      await vi.runAllTimersAsync()
      expect(onError).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
