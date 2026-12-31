import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'

// `tag` is a short pill after the label (e.g. "safe")
export type MenuItem = { label: string; danger?: boolean; sep?: boolean; tag?: string; onClick: () => void }

// popover for the top layer only (the menu escapes row overflow and the graph's
// stacking context), and `manual` rather than `auto`: on macOS `contextmenu` fires
// on mousedown, so an auto popover opened here is light-dismissed by the mouseup
// that follows it. Dismissal is handled below instead, registered one render after
// the event that opened the menu — so that same interaction can't close it.
export default function ContextMenu({ x, y, items, onClose }: {
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.showPopover()
    // clamp before paint, once the menu has a measurable size
    const { width, height } = el.getBoundingClientRect()
    if (x + width > innerWidth) el.style.left = `${Math.max(4, innerWidth - width - 4)}px`
    if (y + height > innerHeight) el.style.top = `${Math.max(4, innerHeight - height - 4)}px`
  }, [x, y])
  // Focus moves in on open and back to the opener on close, but only if it is still
  // here: a click elsewhere has already put focus where the user wants it. A layout
  // effect, so the cleanup runs while the menu is still in the DOM to ask.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const opener = document.activeElement as HTMLElement | null
    el.querySelector('button')?.focus()
    return () => { if (el.contains(document.activeElement)) opener?.focus() }
  }, [])
  useEffect(() => {
    // mousedown covers right-clicks too (they never produce a click event); a
    // right-click on another row closes this menu, then that row reopens it
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    // preventDefault marks the Esc consumed: document hears it before RepoView's
    // window listener, which would otherwise close the diff or search bar too
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }
    const close = () => onClose()
    document.addEventListener('mousedown', away, true)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', close, true) // capture: scrolling panes, not just the window
    return () => {
      document.removeEventListener('mousedown', away, true)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', close, true)
    }
  }, [onClose])
  // Every key stops here: the menu sits inside .graphview in the DOM, whose window
  // listener would otherwise move the row selection on ↑/↓, and RepoView's would run
  // its shortcuts. Which is also why Esc is handled here, not just by `key` above.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation()
    const items = [...(ref.current?.querySelectorAll('button') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    const to = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus() }
    switch (e.key) {
      case 'ArrowDown': return to(i + 1)
      case 'ArrowUp': return to(i < 0 ? -1 : i - 1)
      case 'Home': return to(0)
      case 'End': return to(-1)
      case 'Escape': case 'Tab': e.preventDefault(); return onClose()
    }
  }
  return (
    <div ref={ref} popover="manual" className="ctx-menu" role="menu" style={{ left: x, top: y }} onKeyDown={onKeyDown}>
      {items.map(it => (
        <button
          key={it.label}
          role="menuitem"
          tabIndex={-1}
          className={`ctx-item${it.danger ? ' danger' : ''}${it.sep ? ' sep' : ''}`}
          onClick={() => { onClose(); it.onClick() }}
        >
          {it.label}
          {it.tag && <span className="ctx-tag">{it.tag}</span>}
        </button>
      ))}
    </div>
  )
}
