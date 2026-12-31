import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, a[href], [tabindex]:not([tabindex="-1"])'

// The shell Settings and Add project share: a native modal <dialog>, a fixed 760×548
// box that shrinks to fit the window, a side panel, a 60px header with a close button.
// showModal() puts it in the top layer and makes the page behind it inert, so Tab,
// clicks and screen-reader cursors stay inside without a hand-rolled trap. Focus goes
// to the first control on open and back to whatever opened the dialog on close
// (removing an open dialog from the DOM skips the native restore, hence the effect).
export default function Dialog({ label, className, sideWidth, side, sideFoot, title, closeLabel, onClose, children }: {
  label: string
  className?: string
  sideWidth: number
  side: ReactNode
  sideFoot?: ReactNode
  title: ReactNode
  closeLabel: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  // layout effect: .dialog's display:flex beats the UA's display:none for a closed
  // <dialog>, so it must be modal before the first paint
  useLayoutEffect(() => {
    const d = ref.current
    if (!d) return
    const opener = document.activeElement as HTMLElement | null
    d.showModal()
    d.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => { d.close(); opener?.focus() }
  }, [])

  // The modal owns the keyboard. Inert stops focus, not window listeners, so every
  // key stops here: the app's window-level shortcuts (r refresh, arrows, ⌘F, ⌘J, Esc
  // closing search) can't act on the page behind it. React listens at the root, below
  // window, so stopping the synthetic event keeps the native one from reaching them.
  // Esc is handled here, not left to the native cancel: Chrome may skip `cancel` on a
  // repeated Esc and close the element itself, behind React's back.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  return (
    <dialog
      ref={ref}
      className={`dialog${className ? ` ${className}` : ''}`}
      aria-label={label}
      style={{ '--side-w': `${sideWidth}px` } as CSSProperties}
      // -1: a click on bare dialog chrome focuses the dialog rather than <body>,
      // which would put the next key outside it, past onKeyDown
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // any other close request (e.g. a platform back gesture)
      onCancel={e => { e.preventDefault(); onClose() }}
      // a click on the ::backdrop targets the dialog itself; the layout fills the box,
      // so a click inside always lands on a descendant
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* A container can't be restyled by its own query, hence the inner box. */}
      <div className="dialog-layout">
        <div className="dialog-side">{side}</div>
        <div className="dialog-main">
          <div className="dialog-head">
            <h2>{title}</h2>
            {/* Icon-only: an aria-label is required here, where on a button with
                visible text it would override that text and break voice control. */}
            <button className="dialog-close" onClick={onClose} aria-label={closeLabel}>
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              </svg>
            </button>
          </div>
          {children}
        </div>
        {sideFoot && <div className="dialog-side-foot">{sideFoot}</div>}
      </div>
    </dialog>
  )
}
