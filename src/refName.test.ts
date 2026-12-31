import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { refNameError } from './refName'

const names = [
  'main', 'feat/login', 'v1.2.3', 'release-2026', 'a/b/c', 'x@y', 'ünïcode',
  '', '-x', '@', 'has space', 'a~b', 'a^b', 'a:b', 'a?b', 'a*b', 'a[b', 'a\\b', 'tab\tx',
  'a..b', 'a@{b', '/a', 'a/', 'a//b', 'a.', '.a', 'a/.b', 'a.lock', 'a.lock/b', 'b/a.lock',
]

// The server's own rule is the oracle (newRefName): no leading "-", then git's
// check-ref-format on the full ref. Whatever it says, the dialog must say too.
function gitAccepts(name: string) {
  if (name.startsWith('-')) return false
  try {
    execFileSync('git', ['check-ref-format', `refs/heads/${name}`], { stdio: 'ignore' })
    return true
  } catch { return false }
}

describe('refNameError', () => {
  it.each(names)('agrees with git check-ref-format on %j', name => {
    expect(refNameError(name) === null).toBe(gitAccepts(name))
  })
})
