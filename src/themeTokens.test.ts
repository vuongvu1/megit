import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { DARK_PALETTES, LIGHT_PALETTES } from './settings'

// Every theme-dependent colour goes through a variable, so a theme (or a future
// palette) is just one block of values. See docs/superpowers/specs/2026-12-30-theme-tokens-design.md.
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')
const css = read('./styles.css')

const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) return ''
  return css.slice(start, css.indexOf('}', start))
}
const vars = (b: string) => new Set([...b.matchAll(/(--[\w-]+):/g)].map(m => m[1]))
const dark = block(':root')
const light = block(':root[data-theme="light"]')

describe('theme tokens', () => {
  it('defines the same variables in both themes', () => {
    const d = vars(dark), l = vars(light)
    d.delete('--font-stack') // not a colour: settingsStore overrides it per user
    expect([...d].filter(v => !l.has(v))).toEqual([])
    expect([...l].filter(v => !d.has(v))).toEqual([])
  })

  it('gives every palette the full set of colours', () => {
    const d = vars(dark)
    d.delete('--font-stack')
    for (const p of [...DARK_PALETTES, ...LIGHT_PALETTES].filter(p => p !== 'default')) {
      const b = block(`:root[data-palette="${p}"]`)
      expect(b, p).not.toBe('')
      expect([...vars(b)].sort(), p).toEqual([...d].sort())
    }
  })

  it('keeps colour literals out of rules', () => {
    // diff2html carries its own light/dark variable pair; it's themed in its block
    const d2h = block('.d2h-wrapper')
    const palettes = [...css.matchAll(/:root\[data-palette="[\w-]+"\] \{[^}]*\}/g)].map(m => m[0])
    const rest = palettes.reduce((r, p) => r.replace(p, ''), css.replace(dark, '').replace(light, '')).replace(d2h, '').replace(/\/\*[\s\S]*?\*\//g, '')
    const hex = [...rest.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0])
    // night/day schedule bar and the white icon tile/initials are the same in every theme
    const allowed = ['#3a4152', '#ffd978', '#fff']
    expect(hex.filter(h => !allowed.includes(h))).toEqual([])
  })

  it('keeps colour literals out of graph and commit panel', () => {
    for (const f of ['./GraphView.tsx', './CommitPanel.tsx'])
      expect(read(f).match(/'#[0-9a-fA-F]{3,8}'/g), f).toBeNull()
  })
})
