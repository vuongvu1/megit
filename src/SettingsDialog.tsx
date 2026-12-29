import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CheckIcon, COL, GraphCell, LocalIcon, TagIcon, color } from './GraphView'
import { activeTrail, layout } from './lanes'
import { getSettings, useSettings, setSetting } from './settingsStore'
import { DEFAULTS, PAGE_SIZES, THEME_MODES, ZOOM_PRESETS, isTime, lightSpans, nearestPreset } from './settings'
import { GROUPS, SHORTCUTS, renderKeys } from './shortcuts'

// navigator.platform is deprecated but still the only synchronous way to tell;
// getting this wrong costs a wrong glyph in a reference table, nothing more.
const MAC = /Mac|iPhone|iPad/.test(navigator.platform)

// ui-monospace already resolves to each platform's best mono, so SF Mono, Menlo
// and Consolas would be three more rows doing the same job worse.
const FONTS = [
  { label: 'Ubuntu Mono (bundled)', value: '' },
  { label: 'System monospace', value: 'ui-monospace, monospace' },
  { label: 'System UI', value: 'system-ui, sans-serif' },
]

const SIZE_NAMES = { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' }

// Only shortcuts for filling the field in; any other command can still be typed.
const EDITORS = ['code', 'cursor', 'zed', 'subl']

const SECTIONS = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'history', label: 'History' },
  { id: 'editor', label: 'Editor and diff' },
  { id: 'shortcuts', label: 'Keyboard and mouse' },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

// Made-up history, drawn by the graph's own lane layout, cells and chip styles, so
// it can't drift from the real thing. Nothing here reads the text size or font: both
// apply to the whole page, which is what keeps the preview live.
const SAMPLE = [
  { hash: 'adc44b2', parents: ['40109fe', 'cbb4c71'], ref: 'main', head: true, subject: 'Merge force push', date: 'Dec 10, 26' },
  { hash: 'cbb4c71', parents: ['40109fe'], ref: 'feat/force-push', subject: 'Add force push', date: 'Dec 10, 26' },
  { hash: '40109fe', parents: ['8bb5577'], ref: 'v0.15.0', tag: true, subject: 'Release 0.15.0', date: 'Nov 4, 26' },
]
const { rows: SAMPLE_ROWS, maxLanes } = layout(SAMPLE)
const SAMPLE_TRAIL = activeTrail(SAMPLE, SAMPLE_ROWS, 0)

const GraphPreview = () => (
  <div className="settings-preview" role="img" aria-label="Preview of the commit graph with the current text size and font">
    {SAMPLE.map((c, i) => (
      <div key={c.hash} className="row">
        <span className="refs">
          <span className={`ref-chip${c.head ? ' head' : ''}`} style={{ borderColor: color(SAMPLE_ROWS[i].lane), '--n-icons': c.head ? 2 : 1 } as CSSProperties}>
            {c.head && <CheckIcon />}
            <span className="ref-name">{c.ref}</span>
            {c.tag ? <TagIcon /> : <LocalIcon />}
          </span>
        </span>
        <span className="graph-col">
          <GraphCell row={SAMPLE_ROWS[i]} width={maxLanes * COL} avatarUrl={null} label={null} clipId="" dashes={[]} trail={SAMPLE_TRAIL && SAMPLE_TRAIL[i]} />
        </span>
        <span className="subject">{c.subject}</span>
        <span className="date">{c.date}</span>
        <span className="hash">{c.hash}</span>
      </div>
    ))}
  </div>
)

// Uncontrolled: a time field reads as '' while it is being typed into, and a
// controlled one would snap back to the old value mid-edit. Saved on leaving the
// field, not per keystroke: the "1" of "10:00" already reads as 01:00 and would
// flash the theme. Leaving it unfinished puts the saved time back. onDraft follows
// every complete value, so the day bar can move before anything is saved.
const TimeInput = ({ k, label, onDraft }: { k: 'lightFrom' | 'lightTo'; label: string; onDraft: (v: string) => void }) => (
  <input
    type="time"
    aria-label={label}
    defaultValue={getSettings()[k]}
    onChange={e => { if (isTime(e.target.value)) onDraft(e.target.value) }}
    onBlur={e => {
      if (isTime(e.target.value)) return setSetting(k, e.target.value)
      e.target.value = getSettings()[k]
      onDraft(e.target.value)
    }}
    // Escape closes the dialog, and an unmounting field gets no blur event.
    onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
  />
)

function LightHours() {
  const [from, setFrom] = useState(getSettings().lightFrom)
  const [to, setTo] = useState(getSettings().lightTo)
  return (
    <div className="light-hours" role="group" aria-labelledby="set-hours-l">
      <div className="light-hours-row">
        <span id="set-hours-l">Light hours</span>
        <div className="light-hours-times">
          <TimeInput k="lightFrom" label="Light theme starts" onDraft={setFrom} />
          <span>to</span>
          <TimeInput k="lightTo" label="Light theme ends" onDraft={setTo} />
        </div>
      </div>
      {/* The two fields already say this in words. */}
      <div className="day-bar" aria-hidden="true">
        {lightSpans(from, to).map(([a, b]) => <span key={a} style={{ left: `${a}%`, width: `${b - a}%` }} />)}
      </div>
      <div className="day-scale" aria-hidden="true">
        {['00', '06', '12', '18', '24'].map(h => <span key={h}>{h}</span>)}
      </div>
      <div className="settings-help">{from === to ? 'Light all day.' : 'Dark for the rest of the day.'}</div>
    </div>
  )
}

// A <label> beside a group of buttons announces nothing, so the group points back
// to the row's title by id instead.
function Seg<T extends string>({ id, options, value, onPick, className = '' }: {
  id: string
  options: readonly { id: T; label: string; text?: string; title?: string }[]
  value: T
  onPick: (v: T) => void
  className?: string
}) {
  return (
    <div className={`settings-seg ${className}`} role="group" aria-labelledby={id}>
      {options.map(o => (
        <button key={o.id} data-id={o.id} aria-pressed={o.id === value} aria-label={o.text && o.label} title={o.title} onClick={() => onPick(o.id)}>
          {o.text ?? o.label}
        </button>
      ))}
    </div>
  )
}

const Row = ({ title, help, children }: { title: ReactNode; help?: ReactNode; children: ReactNode }) => (
  <div className="settings-row">
    <div className="settings-text">
      {title}
      {help}
    </div>
    {children}
  </div>
)

function Appearance() {
  const s = useSettings()
  return (
    <>
      <GraphPreview />
      <Row title={<b id="set-theme-l">Theme</b>}>
        <Seg id="set-theme-l" value={s.theme} onPick={m => setSetting('theme', m)}
          options={THEME_MODES.map(m => ({ id: m, label: m[0].toUpperCase() + m.slice(1) }))} />
      </Row>
      {s.theme === 'schedule' && <LightHours />}
      <Row title={<b id="set-size-l">Text size</b>}>
        <Seg id="set-size-l" className="zoom-presets" value={nearestPreset(s.zoom).id}
          onPick={id => setSetting('zoom', ZOOM_PRESETS.find(p => p.id === id)!.zoom)}
          options={ZOOM_PRESETS.map(p => ({ id: p.id, label: SIZE_NAMES[p.id], text: 'Aa', title: `${Math.round(p.zoom * 100)}%` }))} />
      </Row>
      <Row title={<label htmlFor="set-font">Font</label>}>
        <select id="set-font" value={s.fontFamily} onChange={e => setSetting('fontFamily', e.target.value)}>
          {FONTS.map(f => <option key={f.label} value={f.value}>{f.label}</option>)}
        </select>
      </Row>
    </>
  )
}

function History() {
  const s = useSettings()
  return (
    <>
      <Row
        title={<b id="set-avatars-l">Author avatars</b>}
        help={<div id="set-avatars-h" className="settings-help">Loads photos from GitHub and gravatar.com. When off, megit shows initials and makes no outbound requests.</div>}
      >
        <button className="settings-switch" role="switch" aria-checked={s.avatars} aria-labelledby="set-avatars-l" aria-describedby="set-avatars-h" onClick={() => setSetting('avatars', !s.avatars)}>
          <span />
        </button>
      </Row>
      <Row
        title={<label htmlFor="set-page">Commits per load</label>}
        help={<div id="set-page-h" className="settings-help">Higher means fewer loads while scrolling, but a slower first paint on big repositories. Search covers loaded commits only, unless you choose “Search all history”.</div>}
      >
        <select id="set-page" aria-describedby="set-page-h" value={s.pageSize} onChange={e => setSetting('pageSize', Number(e.target.value))}>
          {PAGE_SIZES.map(n => <option key={n} value={n}>{n}{n === DEFAULTS.pageSize ? ' (default)' : ''}</option>)}
        </select>
      </Row>
    </>
  )
}

function EditorAndDiff() {
  const s = useSettings()
  return (
    <>
      <Row
        title={<label htmlFor="set-editor">Editor command</label>}
        help={<div id="set-editor-h" className="settings-help">The toolbar’s editor button runs this with the repository path. It must be on the PATH of the shell that started megit.</div>}
      >
        <div className="settings-editor">
          <input
            id="set-editor"
            type="text"
            aria-describedby="set-editor-h"
            spellCheck={false}
            autoComplete="off"
            placeholder={DEFAULTS.editor}
            value={s.editor}
            onChange={e => setSetting('editor', e.target.value)}
          />
          <div className="settings-picks" role="group" aria-label="Common editors">
            {EDITORS.map(c => <button key={c} aria-pressed={c === s.editor} onClick={() => setSetting('editor', c)}><code>{c}</code></button>)}
          </div>
        </div>
      </Row>
      <Row title={<b id="set-diff-l">Diff view</b>} help={<div className="settings-help">Split shows old and new side by side.</div>}>
        <Seg id="set-diff-l" value={s.diffSplit ? 'split' : 'unified'} onPick={v => setSetting('diffSplit', v === 'split')}
          options={[{ id: 'unified', label: 'Unified' }, { id: 'split', label: 'Split' }]} />
      </Row>
    </>
  )
}

const Shortcuts = () => (
  <>
    {GROUPS.map(g => (
      <div key={g} className="sc-group">
        <div className="sc-group-name">{g}</div>
        {SHORTCUTS.filter(sc => sc.group === g).map(sc => (
          <div key={sc.keys} className="sc-row">
            <div className="sc-keys">
              {renderKeys(sc.keys, MAC).map((alt, i) => (
                <span key={i} className="sc-alt">
                  {alt.map((k, j) => (
                    <span key={k}>
                      {j > 0 && (
                        <svg className="sc-plus" viewBox="0 0 8 8" width="8" height="8" aria-hidden="true">
                          <path d="M4 1.5v5M1.5 4h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                        </svg>
                      )}
                      <kbd>{k}</kbd>
                    </span>
                  ))}
                </span>
              ))}
            </div>
            <span className="sc-label">{sc.label}</span>
          </div>
        ))}
      </div>
    ))}
  </>
)

const PANELS: Record<SectionId, () => ReactNode> = { appearance: Appearance, history: History, editor: EditorAndDiff, shortcuts: Shortcuts }

// Reuses .modal-backdrop / .modal, and DirBrowser's Escape-to-close effect.
export default function Settings({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<SectionId>('appearance')
  const navRef = useRef<HTMLElement>(null)
  const Panel = PANELS[section]

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  // Into the dialog on open, back to whatever opened it on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    navRef.current?.querySelector('button')?.focus()
    return () => opener?.focus()
  }, [])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-label="Settings" onClick={e => e.stopPropagation()}>
        {/* A container can't be restyled by its own query, hence the inner box. */}
        <div className="settings-layout">
          <nav className="settings-nav" ref={navRef} aria-label="Settings sections">
            <h1>Settings</h1>
            {SECTIONS.map(x => (
              <button key={x.id} aria-current={x.id === section || undefined} onClick={() => setSection(x.id)}>{x.label}</button>
            ))}
          </nav>
          <div className="settings-main">
            <div className="settings-head">
              <h2>{SECTIONS.find(x => x.id === section)!.label}</h2>
              {/* Icon-only: an aria-label is required here, where on a button with
                  visible text it would override that text and break voice control. */}
              <button className="settings-close" onClick={onClose} aria-label="Close settings">
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                  <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                </svg>
              </button>
            </div>
            {/* Keyed so a new section starts at the top instead of the old scroll position. */}
            <div
              className="settings-body"
              key={section}
              // Shortcuts has no control to tab to, so the list itself takes focus and arrow keys scroll it.
              {...(section === 'shortcuts' && { tabIndex: 0, role: 'region', 'aria-label': 'Keyboard and mouse shortcuts' })}
            ><Panel /></div>
          </div>
          <div className="settings-foot">
            <span>megit v{__VERSION__}</span>
            <span>by <a href="https://github.com/vuongvu1/megit" target="_blank" rel="noreferrer">Hoang Vuong Vu</a></span>
            <a href="https://www.paypal.me/vuonghoangvu" target="_blank" rel="noreferrer">Support megit ❤️</a>
          </div>
        </div>
      </div>
    </div>
  )
}
