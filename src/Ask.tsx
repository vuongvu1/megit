import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'

// Themed stand-in for window.prompt(): a one-field modal that resolves to the
// trimmed text, or null on cancel. prompt() blocked the main thread (SSE refreshes
// queued behind it), ignored the theme, and let a bad branch name reach git only to
// come back as an error toast; `validate` refuses it inline instead.
//
// ponytail: module-level `open`, like Toast's `push`. One <AskHost/> in App; a second
// ask() while one is open replaces it, and the first resolves null.
type Req = { id: number; label: string; value: string; validate?: (v: string) => string | null; resolve: (v: string | null) => void }
let open: (r: Req) => void = r => r.resolve(null)
let seq = 0

export const ask = (label: string, value = '', validate?: Req['validate']) =>
  new Promise<string | null>(resolve => open({ id: ++seq, label, value, validate, resolve }))

export default function AskHost() {
  const [req, setReq] = useState<Req | null>(null)
  useEffect(() => {
    open = r => setReq(prev => { prev?.resolve(null); return r })
  }, [])
  return req ? <AskDialog key={req.id} req={req} done={v => { req.resolve(v); setReq(null) }} /> : null
}

function AskDialog({ req, done }: { req: Req; done: (v: string | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [v, setV] = useState(req.value)
  const error = req.validate?.(v.trim()) ?? null

  // layout effect: shown modal before the first paint. Focus goes back to whatever
  // was focused before, since removing an open dialog skips the native restore.
  useLayoutEffect(() => {
    const d = ref.current
    if (!d) return
    const opener = document.activeElement as HTMLElement | null
    d.showModal()
    d.querySelector('input')?.select()
    return () => { d.close(); opener?.focus() }
  }, [])

  // Every key stops here so the app's window-level shortcuts can't fire behind it
  // (see Dialog.tsx). Esc is ours, not the native cancel, which Chrome may skip.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); done(null) }
  }

  return (
    <dialog ref={ref} className="ask" aria-label={req.label} onKeyDown={onKeyDown} onCancel={e => { e.preventDefault(); done(null) }}>
      <form onSubmit={e => { e.preventDefault(); if (!error) done(v.trim()) }}>
        <label>
          {req.label}
          <input value={v} onChange={e => setV(e.target.value)} spellCheck={false} aria-invalid={!!(v.trim() && error)} aria-describedby="ask-error" />
        </label>
        {/* reserved line, so the dialog doesn't jump as the message comes and goes */}
        <div id="ask-error" className="ask-error" aria-live="polite">{v.trim() ? error : null}</div>
        <div className="ask-actions">
          <button type="button" onClick={() => done(null)}>Cancel</button>
          <button type="submit" className="primary" disabled={!!error}>OK</button>
        </div>
      </form>
    </dialog>
  )
}
