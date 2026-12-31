import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Error surface for the git mutations, plus the odd notice with an action. `alert()` did this job but blocks the event
// loop — SSE refreshes queue behind it — and only ever shows one message, so a
// second failure overwrites the first before it is read.
//
// ponytail: module-level `push`, not a context provider. One <Toasts/> lives in
// App, so there is nothing to thread through the tree. Breaks the day a second
// host renders; a provider is the upgrade path.
type Action = { label: string; run: () => void }
type Toast = { m: string; info?: boolean; action?: Action }
let push: (t: Toast) => void = () => {}
let seq = 0

export const toastErr = (m: string) => push({ m })
export const toastInfo = (m: string, action?: Action) => push({ m, info: true, action })
// A copy with no visible result reads as a click that did nothing.
export const copyText = (text: string, what: string) =>
  void navigator.clipboard.writeText(text).then(() => toastInfo(`Copied ${what}`), () => toastErr(`Couldn't copy the ${what}`))

// Stays up while pointed at or focused, then gets its full time again: an action
// nobody can reach in time is no action.
function ToastItem({ t, close }: { t: Toast; close: () => void }) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const id = setTimeout(close, 6000)
    return () => clearTimeout(id)
  }, [held])
  return (
    // role=alert keeps the announcement alert() gave for free.
    <div
      className={t.info ? 'toast info' : 'toast'}
      role={t.info ? 'status' : 'alert'}
      onClick={close}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={e => setHeld(e.currentTarget.contains(document.activeElement))}
      onFocus={() => setHeld(true)}
      onBlur={e => setHeld(e.currentTarget.matches(':hover'))}
    >
      {t.m}
      {/* The click bubbles to the toast, which dismisses it. */}
      {t.action && <button onClick={t.action.run}>{t.action.label}</button>}
    </div>
  )
}

export default function Toasts() {
  const [msgs, setMsgs] = useState<(Toast & { id: number })[]>([])

  // In an effect, not the render body: setMsgs is stable, so wiring once keeps
  // render pure and survives StrictMode's double invoke.
  useEffect(() => {
    push = toast => {
      const id = ++seq
      setMsgs(l => [...l, { ...toast, id }])
    }
  }, [])

  // Top layer, raised again on every change: the only way above an open modal
  // <dialog>, which no z-index beats. The modal makes it inert (no click-to-dismiss
  // while one is open), but the message shows.
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.matches(':popover-open')) el.hidePopover()
    el.showPopover()
  }, [msgs])

  if (!msgs.length) return null
  return (
    <div ref={ref} popover="manual" className="toasts">
      {msgs.map(t => <ToastItem key={t.id} t={t} close={() => setMsgs(l => l.filter(x => x.id !== t.id))} />)}
    </div>
  )
}
