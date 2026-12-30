import { useEffect, useRef } from 'react'
import type { Scope } from './search'

// A docked row between the toolbar and the graph, shown only while searching.
//
// Outside .graphview on purpose: GraphView's arrow-key handler bails unless the event
// target is document.body or inside .graphview, so ↑/↓ stay ordinary text-cursor
// movement in the input without a second guard there. Esc is RepoView's window
// listener, so it closes the bar from anywhere, not only from the input.
export default function SearchBar({
  seq, value, status, canStep, scope, loaded, onChange, onScope, onPrev, onNext, onClose,
}: {
  seq: number
  value: string
  status: string
  canStep: boolean
  scope: Scope
  loaded: number
  onChange: (v: string) => void
  onScope: (s: Scope) => void
  onPrev: () => void
  onNext: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  // seq, not a mount-only effect: ⌘F while the bar is already open must re-focus and
  // select, so the next query replaces the last one instead of appending to it.
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [seq])

  const scopes: [Scope, string][] = [['latest', `Latest ${loaded} commit${loaded === 1 ? '' : 's'}`], ['all', 'All history']]
  const info = `Searches the ${loaded} commits loaded in the graph. Scrolling loads more; Settings › Commits per load sets how many at a time.`
  return (
    <div className="searchbar" role="search">
      <label className="sb-field">
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
        <input
          ref={ref}
          value={value}
          placeholder="Search commits"
          aria-label="Search commits"
          spellCheck={false}
          onChange={e => onChange(e.target.value)}
          // Enter lives on the input rather than the window listener: it must only step
          // matches while the bar has focus, and it must not fight the commit-message form.
          onKeyDown={e => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (e.shiftKey) onPrev()
            else onNext()
          }}
        />
      </label>
      <div className="sb-steps">
        <button className="sb-icon" onClick={onPrev} disabled={!canStep} title="Previous match (⇧⏎)" aria-label="Previous match">
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 10L8 5.5l4.5 4.5" /></svg>
        </button>
        <button className="sb-icon" onClick={onNext} disabled={!canStep} title="Next match (⏎)" aria-label="Next match">
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 6L8 10.5 12.5 6" /></svg>
        </button>
      </div>
      {/* polite + atomic: screen readers hear "3 of 7" whole, after typing pauses */}
      <span className="sb-status" aria-live="polite" aria-atomic="true">{status}</span>
      <div className="sb-scope" role="group" aria-label="Search in">
        {scopes.map(([id, text]) => (
          <button key={id} aria-pressed={scope === id} onClick={() => onScope(id)}>{text}</button>
        ))}
      </div>
      {/* focusable so keyboard users get the tip too; the CSS tip shows on hover and focus */}
      <span className="sb-info" tabIndex={0} role="img" aria-label={info} data-tip={info}>
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 7.25V11M8 5h.01" />
        </svg>
      </span>
      <button className="sb-icon" onClick={onClose} title="Close (Esc)" aria-label="Close search">
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
      </button>
    </div>
  )
}
