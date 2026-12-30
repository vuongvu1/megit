import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { api, jsonInit } from './api'
import type { Config } from './App'
import Dialog from './Dialog'
import { addFooter, crumbs } from './dirPick'
import { base, tilde } from './paths'

type FsDir = { path: string; parent: string | null; dirs: { name: string; path: string; isRepo: boolean }[]; isRepo: boolean }

// Deterministic hue from the full path, so a repo keeps the same colour across
// sessions and two checkouts of the same project stay distinguishable.
const hue = (p: string) => {
  let h = 0
  for (let i = 0; i < p.length; i++) h = (h * 31 + p.charCodeAt(i)) % 360
  return h
}

// A browser won't reuse a cached 404 for an <img>, so a repo with no icon would
// re-request on every picker open. Module scope: the picker unmounts on close.
const noIcon = new Set<string>()

// The repo's own favicon when it ships one, its initial on a stable colour when
// it doesn't. The <img> paints over the chip rather than replacing it, so the
// list never reflows while icons load.
function RepoIcon({ path }: { path: string }) {
  const [state, setState] = useState<'load' | 'ok' | 'fail'>(() => (noIcon.has(path) ? 'fail' : 'load'))
  return (
    <span
      className={`repo-logo${state === 'ok' ? ' has-icon' : ''}`}
      style={state === 'ok' ? undefined : { background: `hsl(${hue(path)} 42% 42%)` }}
    >
      {state !== 'fail' && (
        <img
          src={`/api/favicon?repo=${encodeURIComponent(path)}`}
          alt=""
          onLoad={() => setState('ok')}
          onError={() => {
            noIcon.add(path)
            setState('fail')
          }}
        />
      )}
      {state !== 'ok' && base(path).charAt(0).toUpperCase()}
    </span>
  )
}

// Where the browser reopens. A folder that has gone since falls back to home.
const LAST_DIR = 'megit-browse-dir'

const icon = (d: string, size = 16) => (
  <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.split('|').map(p => <path key={p} d={p} />)}
  </svg>
)
const UpIcon = () => icon('M8 13V3|M3.5 7.5L8 3l4.5 4.5')
const FolderIcon = () => icon('M1.5 12.5v-9h4.5l1.5 2h7v7z')
const ChevronIcon = () => icon('M5 2.5L9.5 7 5 11.5', 14)
// the toolbar's Branch glyph: a repo is "something with branches"
const RepoGlyph = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="4.5" cy="3" r="1.75" />
    <circle cx="4.5" cy="13" r="1.75" />
    <circle cx="11.5" cy="3" r="1.75" />
    <path d="M4.5 4.75v6.5" />
    <path d="M11.5 4.75v1.25a3 3 0 0 1-3 3H4.5" />
  </svg>
)

export default function DirBrowser({ recent, open, home, active, onPicked, onSelect, onClose }: {
  recent: string[]
  open: string[] // the repos in the tab bar
  home: string
  active: string | null
  onPicked: (c: Config) => void
  onSelect: (r: string) => void
  onClose: () => void
}) {
  const [dir, setDir] = useState<FsDir | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)

  const load = (path?: string, fallback = false) => {
    setError('')
    api<FsDir>(`/api/fs${path ? `?path=${encodeURIComponent(path)}` : ''}`)
      .then(d => {
        setDir(d)
        setSelected(null)
        localStorage.setItem(LAST_DIR, d.path)
      })
      .catch(e => (fallback ? load() : setError(e.message)))
  }
  useEffect(() => { load(localStorage.getItem(LAST_DIR) ?? undefined, true) }, [])

  // Matches the full path, not just the basename: two checkouts of the same repo
  // are only distinguishable by their parent directories.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? recent.filter(r => r.toLowerCase().includes(q)) : recent
  }, [recent, query])

  // Arrows move a highlight through the filtered list without leaving the search
  // field, Enter opens it; Tab still reaches every row as a button.
  const onFilterKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const d = e.key === 'ArrowDown' ? 1 : -1
      setCursor(c => Math.max(0, Math.min(shown.length - 1, c + d)))
    } else if (e.key === 'Enter' && shown[cursor]) {
      e.preventDefault()
      openRepo(shown[cursor])
    }
  }

  const pick = (path: string) =>
    api<Config>('/api/repos', jsonInit('POST', { path })).then(onPicked).catch(e => setError(e.message))

  // An already-open repo is a tab switch, not a re-add: adding it again would
  // reorder nothing and just round-trip the config.
  const openRepo = (path: string) => {
    if (!open.includes(path)) return pick(path)
    onSelect(path)
    onClose()
  }

  const foot = dir && addFooter({ selected, dir: { ...dir, empty: dir.dirs.length === 0 }, open, home, error })
  const trail = dir ? crumbs(dir.path, home) : []

  return (
    <Dialog
      label="Add project"
      className="add-project"
      sideWidth={256}
      title="Browse folders"
      closeLabel="Close add project"
      onClose={onClose}
      side={(
        <div className="ap-side">
          <h1>Add project</h1>
          <input
            type="search"
            className="ap-search"
            aria-label="Search recent projects"
            placeholder="Search recent"
            value={query}
            onChange={e => { setQuery(e.target.value); setCursor(0) }}
            onKeyDown={onFilterKey}
          />
          <div className="ap-list ap-recent" role="group" aria-label="Recent projects">
            {shown.map((r, i) => (
              <button
                key={r}
                className={`ap-row${i === cursor ? ' cur' : ''}`}
                aria-current={r === active || undefined}
                title={tilde(r, home)}
                onClick={() => openRepo(r)}
                ref={i === cursor ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined}
              >
                <RepoIcon path={r} />
                <span className="ap-name">{base(r)}</span>
                {open.includes(r) && <span className="ap-meta">Open</span>}
              </button>
            ))}
            {shown.length === 0 && (
              <p className="ap-empty">{recent.length ? 'No recent project matches.' : 'No recent projects yet.'} Browse for its folder instead.</p>
            )}
          </div>
        </div>
      )}
    >
      {dir && foot && (
        <>
          <nav className="ap-crumbs" aria-label="Folder path">
            <button className="ap-row ap-up" aria-label="Up one folder" disabled={!dir.parent} onClick={() => dir.parent && load(dir.parent)}>
              <UpIcon />
            </button>
            {trail.map((c, i) => (
              <span key={c.path} className="ap-crumb">
                {i > 0 && <span className="ap-sep" aria-hidden="true">/</span>}
                <button
                  className="ap-row"
                  aria-current={i === trail.length - 1 ? 'location' : undefined}
                  onClick={() => load(c.path)}
                >{c.name}</button>
              </span>
            ))}
          </nav>
          <div className="ap-list ap-folders" role="group" aria-label="Folders">
            {dir.dirs.map(d => (
              <button
                key={d.path}
                className="ap-row"
                aria-pressed={d.isRepo ? d.path === selected : undefined}
                // a repo is picked here and added from the footer; any other folder opens
                onClick={() => (d.isRepo ? setSelected(d.path === selected ? null : d.path) : load(d.path))}
              >
                <span className={d.isRepo ? 'ap-glyph repo' : 'ap-glyph'}>{d.isRepo ? <RepoGlyph /> : <FolderIcon />}</span>
                <span className="ap-name">{d.name}</span>
                {open.includes(d.path) ? <span className="ap-meta">Open</span> : recent.includes(d.path) && <span className="ap-meta">Recent</span>}
                {!d.isRepo && <span className="ap-glyph"><ChevronIcon /></span>}
              </button>
            ))}
          </div>
          <div className="ap-foot">
            <span className={error ? 'ap-hint error' : 'ap-hint'} aria-live="polite" title={foot.hint}>{foot.hint}</span>
            <button className="ap-add" disabled={!foot.target} onClick={() => foot.target && openRepo(foot.target)}>{foot.label}</button>
          </div>
        </>
      )}
    </Dialog>
  )
}
