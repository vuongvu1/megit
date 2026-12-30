import { describe, it, expect } from 'vitest'
import { DEFAULTS, PAGE_SIZES, ZOOM_PRESETS, clampZoom, nearestPreset, parse, fontStack, isLightAt, lightSpans, nextSwitch, themeAt, toggleOverride } from './settings'

describe('clampZoom', () => {
  it('holds the range and snaps to 0.1 steps', () => {
    expect(clampZoom(1)).toBe(1)
    expect(clampZoom(0.4)).toBe(0.8)
    expect(clampZoom(9)).toBe(1.6)
    expect(clampZoom(1.24)).toBe(1.2)
    expect(clampZoom(1.25)).toBeCloseTo(1.3)
  })
})

describe('parse', () => {
  it('returns the defaults for no stored value', () => {
    expect(parse(null, DEFAULTS)).toEqual(DEFAULTS)
  })

  it('returns the defaults for corrupt JSON rather than throwing', () => {
    expect(parse('{not json', DEFAULTS)).toEqual(DEFAULTS)
  })

  it('merges a partial stored object over the defaults', () => {
    expect(parse('{"zoom":1.2}', DEFAULTS)).toEqual({ ...DEFAULTS, zoom: 1.2 })
  })

  it('keeps known palettes and drops unknown ones', () => {
    expect(parse('{"darkPalette":"nord","lightPalette":"catppuccin-latte"}', DEFAULTS))
      .toEqual({ ...DEFAULTS, darkPalette: 'nord', lightPalette: 'catppuccin-latte' })
    // a light palette on the dark side would paint dark text on a dark ground
    expect(parse('{"darkPalette":"catppuccin-latte","lightPalette":42}', DEFAULTS)).toEqual(DEFAULTS)
    expect(parse('{"darkPalette":"monokai"}', DEFAULTS).darkPalette).toBe('default')
  })

  it('ignores fields of the wrong type', () => {
    expect(parse('{"zoom":"big","avatars":"yes"}', DEFAULTS)).toEqual(DEFAULTS)
  })

  it('clamps a stored zoom that is out of range', () => {
    expect(parse('{"zoom":42}', DEFAULTS).zoom).toBe(1.6)
  })

  it('keeps a stored page size that is on the list', () => {
    expect(parse('{"pageSize":500}', DEFAULTS).pageSize).toBe(500)
  })

  it('falls back for a page size that is not one of the options', () => {
    expect(parse('{"pageSize":7}', DEFAULTS).pageSize).toBe(DEFAULTS.pageSize)
    expect(parse('{"pageSize":"200"}', DEFAULTS).pageSize).toBe(DEFAULTS.pageSize)
  })

  it('keeps a stored editor command and falls back for a blank one', () => {
    expect(parse('{"editor":"cursor -n"}', DEFAULTS).editor).toBe('cursor -n')
    expect(parse('{"editor":"  "}', DEFAULTS).editor).toBe('code')
    expect(parse('{"editor":3}', DEFAULTS).editor).toBe('code')
  })

  it('honours a caller-supplied default, for the diff-split migration', () => {
    const migrated = { ...DEFAULTS, diffSplit: true }
    expect(parse(null, migrated).diffSplit).toBe(true)
    expect(parse('{"diffSplit":false}', migrated).diffSplit).toBe(false)
  })
})

describe('fontStack', () => {
  it('is empty for the bundled default, so the :root value applies', () => {
    expect(fontStack('')).toBe('')
    expect(fontStack('   ')).toBe('')
  })

  it('quotes a single family and appends the fallbacks', () => {
    expect(fontStack('JetBrains Mono')).toBe("'JetBrains Mono', 'Ubuntu Mono', ui-monospace, monospace")
  })

  it('leaves an already-comma-separated stack unquoted', () => {
    expect(fontStack('ui-monospace, monospace')).toBe("ui-monospace, monospace, 'Ubuntu Mono', ui-monospace, monospace")
  })

  it('strips characters that would corrupt the CSS value', () => {
    expect(fontStack('Evil"; }')).toBe("'Evil', 'Ubuntu Mono', ui-monospace, monospace")
  })

  it('strips before deciding the comma-bypass: a genuinely comma-separated value after stripping stays unquoted', () => {
    // 'Evil"; }, x' strips its quote, semicolon and braces down to 'Evil , x',
    // which still contains a comma — asserting the strip runs before the
    // comma check, not after (a post-strip check on the raw string would see
    // no comma pre-strip and wrongly quote the whole thing).
    expect(fontStack('Evil"; }, x')).toBe("Evil , x, 'Ubuntu Mono', ui-monospace, monospace")
  })
})

describe('nearestPreset', () => {
  it('matches a preset exactly', () => {
    for (const p of ZOOM_PRESETS) expect(nearestPreset(p.zoom).id).toBe(p.id)
  })

  it('lights the closest button for a value no preset produces', () => {
    expect(nearestPreset(1.05).id).toBe('md')
    expect(nearestPreset(1.15).id).toBe('lg')
    expect(nearestPreset(1.6).id).toBe('xl')   // above the top preset, from an older build
    expect(nearestPreset(0.5).id).toBe('sm')
  })
})

describe('PAGE_SIZES', () => {
  it('offers the default, and nothing the server would cap', () => {
    expect(PAGE_SIZES).toContain(DEFAULTS.pageSize)
    expect(Math.max(...PAGE_SIZES)).toBeLessThanOrEqual(5000)
  })
})

const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m)

describe('isLightAt', () => {
  it('includes the start and excludes the end', () => {
    expect(isLightAt(at(7, 59), '08:00', '18:00')).toBe(false)
    expect(isLightAt(at(8), '08:00', '18:00')).toBe(true)
    expect(isLightAt(at(17, 59), '08:00', '18:00')).toBe(true)
    expect(isLightAt(at(18), '08:00', '18:00')).toBe(false)
  })
  it('wraps past midnight', () => {
    expect(isLightAt(at(23), '20:00', '06:00')).toBe(true)
    expect(isLightAt(at(5), '20:00', '06:00')).toBe(true)
    expect(isLightAt(at(12), '20:00', '06:00')).toBe(false)
  })
  it('is light all day for equal times', () => {
    expect(isLightAt(at(3), '08:00', '08:00')).toBe(true)
  })
})

describe('nextSwitch', () => {
  it('finds the next boundary strictly after now', () => {
    expect(nextSwitch(at(7), '08:00', '18:00')).toEqual(at(8))
    expect(nextSwitch(at(8), '08:00', '18:00')).toEqual(at(18))
    expect(nextSwitch(at(18), '08:00', '18:00')).toEqual(new Date(2026, 5, 16, 8))
  })
  it('handles a window across midnight', () => {
    expect(nextSwitch(at(21), '20:00', '06:00')).toEqual(new Date(2026, 5, 16, 6))
  })
  it('has nothing to wait for when the times are equal', () => {
    expect(nextSwitch(at(3), '08:00', '08:00')).toBeNull()
  })
})

describe('parse: theme', () => {
  it('defaults to dark, 08:00 to 18:00', () => {
    expect(DEFAULTS).toMatchObject({ theme: 'dark', lightFrom: '08:00', lightTo: '18:00' })
  })
  it('keeps valid values', () => {
    const v = { theme: 'schedule', lightFrom: '20:00', lightTo: '06:30' }
    expect(parse(JSON.stringify(v), DEFAULTS)).toMatchObject(v)
  })
  it('falls back per field for invalid ones', () => {
    const p = parse('{"theme":"blue","lightFrom":"25:00","lightTo":"8:00"}', DEFAULTS)
    expect(p).toMatchObject({ theme: 'dark', lightFrom: '08:00', lightTo: '18:00' })
  })
  it('keeps a migrated light theme when older settings lack the field', () => {
    expect(parse('{"zoom":1.2}', { ...DEFAULTS, theme: 'light' }).theme).toBe('light')
  })
})

describe('lightSpans', () => {
  it('is one stretch of the day, in percent', () => {
    expect(lightSpans('06:00', '18:00')).toEqual([[25, 75]])
  })
  it('splits in two when the hours cross midnight', () => {
    expect(lightSpans('18:00', '06:00')).toEqual([[0, 25], [75, 100]])
  })
  it('has no empty stretch when light ends at midnight', () => {
    expect(lightSpans('18:00', '00:00')).toEqual([[75, 100]])
  })
  it('covers the whole day for equal times', () => {
    expect(lightSpans('08:00', '08:00')).toEqual([[0, 100]])
  })
})

describe('theme override', () => {
  const sched = { theme: 'schedule' as const, lightFrom: '08:00', lightTo: '18:00' }

  it('flips the scheduled theme until the next switch', () => {
    const o = toggleOverride(at(10), '08:00', '18:00', null)
    expect(o).toEqual({ theme: 'dark', until: at(18).getTime() })
    expect(themeAt(at(10), sched, true, o)).toBe('dark')
    expect(themeAt(at(17, 59), sched, true, o)).toBe('dark')
    // the switch arrives: the schedule takes over again (18:00 is dark anyway)
    expect(themeAt(at(18), sched, true, o)).toBe('dark')
    expect(themeAt(new Date(2026, 5, 16, 8), sched, true, o)).toBe('light')
  })

  it('cancels an active override on a second toggle', () => {
    const o = toggleOverride(at(20), '08:00', '18:00', null)
    expect(o).toEqual({ theme: 'light', until: new Date(2026, 5, 16, 8).getTime() })
    expect(toggleOverride(at(21), '08:00', '18:00', o)).toBeNull()
    expect(themeAt(at(21), sched, true, null)).toBe('dark')
  })

  it('treats an expired override as none', () => {
    const stale = { theme: 'dark' as const, until: at(9).getTime() }
    expect(themeAt(at(10), sched, true, stale)).toBe('light')
    expect(toggleOverride(at(10), '08:00', '18:00', stale)).toEqual({ theme: 'dark', until: at(18).getTime() })
  })

  it('lasts until cancelled when the schedule never switches', () => {
    expect(toggleOverride(at(10), '08:00', '08:00', null)).toEqual({ theme: 'dark', until: Infinity })
  })

  it('is ignored outside Schedule mode', () => {
    const o = { theme: 'dark' as const, until: Infinity }
    expect(themeAt(at(10), { ...sched, theme: 'light' }, true, o)).toBe('light')
    expect(themeAt(at(10), { ...sched, theme: 'system' }, true, o)).toBe('light')
    expect(themeAt(at(10), { ...sched, theme: 'system' }, false, o)).toBe('dark')
  })
})
