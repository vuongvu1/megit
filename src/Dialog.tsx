import { useEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, a[href], [tabindex]:not([tabindex="-1"])'

// The shell Settings and Add project share: scrim, a fixed 760×548 box that shrinks
// to fit the window, a side panel, a 60px header with a close button, Escape to
// close and a focus trap. Focus goes to the first control on open and back to
// whatever opened the dialog on close.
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
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => opener?.focus()
  }, [])

  // Tab and Shift+Tab wrap inside the dialog instead of reaching the page behind it.
  const trap = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const all = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
    if (!all.length) return
    const first = all[0], last = all[all.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={ref}
        className={`dialog${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={{ '--side-w': `${sideWidth}px` } as CSSProperties}
        onClick={e => e.stopPropagation()}
        onKeyDown={trap}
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
      </div>
    </div>
  )
}
