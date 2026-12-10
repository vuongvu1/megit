import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const dir = join(homedir(), '.config', 'megit')
const file = join(dir, 'config.json')

export type Config = { repos: string[]; activeRepo: string | null; recent: string[] }

export function loadConfig(): Config {
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    return { repos: [], activeRepo: null, recent: [] }
  }
  try {
    // Spread order matters: a config written before `recent` existed gets the default.
    return { recent: [], ...JSON.parse(raw) }
  } catch {
    // An unreadable config must not be silently replaced by the next save — that would
    // wipe the user's repo list. Move it aside so it can be restored by hand.
    const bak = `${file}.bak`
    renameSync(file, bak)
    console.warn(`megit: ${file} is not valid JSON; moved it to ${bak} and started fresh`)
    return { repos: [], activeRepo: null, recent: [] }
  }
}

export function saveConfig(c: Config): void {
  mkdirSync(dir, { recursive: true })
  // Write-then-rename is atomic on one filesystem: a crash mid-write leaves the old file intact.
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(c, null, 2))
  renameSync(tmp, file)
}

// MRU: most recent first, deduped, capped. The cap is what keeps the config file
// from growing without bound as repos come and go.
export function touchRecent(recent: string[], path: string, limit = 12): string[] {
  return [path, ...recent.filter(r => r !== path)].slice(0, limit)
}

export function isPermutation(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const as = [...a].sort()
  const bs = [...b].sort()
  return as.every((v, i) => v === bs[i])
}
