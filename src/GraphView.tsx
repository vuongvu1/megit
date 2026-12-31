import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import type { Commit, StashEntry, StatusEntry, Tracking } from '../server/parse.ts'
import { api, jsonInit } from './api'
import ContextMenu, { type MenuItem } from './ContextMenu'
import { branchMenu, chipRef, conflictPrompt, type RefChip } from './branchMenu'
import { commitMenu, headAncestors } from './commitMenu'
import { layout, stashSlot, activeTrail, type LaneRow, type TrailRow } from './lanes'
import { rowOrder, sameRow, step } from './rowNav'
import type { Selection } from './RepoView'
import { copyText, toastErr } from './Toast'
import { useAvatar, initials } from './avatar'
import { tilde } from './paths'
import { matchReason, splitMatch } from './search'

const ROW = 28
export const COL = 18
const AV_R = 10
// --lane-0…7 in styles.css, per theme: switching theme repaints without a re-render
export const color = (l: number) => `var(--lane-${l % 8})`

// %D entries: "HEAD -> main", "main", "origin/main", "tag: v1.0", "HEAD" (detached).
// Local + remote refs with the same branch name merge into one chip with both icons.
function parseRefs(refs: string[], remotes: string[]): RefChip[] {
  const chips = new Map<string, RefChip>()
  const get = (name: string) => {
    let c = chips.get(name)
    if (!c) {
      c = { name, local: false, remote: false, tag: false, head: false }
      chips.set(name, c)
    }
    return c
  }
  for (let r of refs) {
    if (!r) continue
    let head = false
    if (r.startsWith('HEAD -> ')) {
      head = true
      r = r.slice(8)
    }
    if (r.startsWith('tag: ')) {
      get(r.slice(5)).tag = true
      continue
    }
    const remote = remotes.find(rm => r.startsWith(rm + '/'))
    if (remote) {
      const name = r.slice(remote.length + 1)
      if (name === 'HEAD') continue // origin/HEAD symref — noise
      const c = get(name)
      c.remote = true
      c.remoteRef ??= r // first remote wins when several carry the branch
    } else {
      const c = get(r)
      c.local = true
      if (head || r === 'HEAD') c.head = true
    }
  }
  // branches left, tags right — sort is stable, so git's own order survives within each group
  return [...chips.values()].sort((a, b) => Number(a.tag) - Number(b.tag))
}

export const LocalIcon = () => (
  <svg className="ref-icon" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="1.5" y="2.5" width="13" height="9" rx="1" />
    <path d="M5 14.5h6" />
  </svg>
)

// The octocat. Exported because RepoView's "open on GitHub" toolbar link needs
// the same mark — a 700-character path is worth having exactly one copy of.
export const GithubIcon = ({ size, className }: { size: number; className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
)

export const TagIcon = () => (
  <svg className="ref-icon" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M2 2h5.2L14 8.8 8.8 14 2 7.2z" />
    <circle cx="5.5" cy="5.5" r="1" fill="currentColor" stroke="none" />
  </svg>
)

export const CheckIcon = () => (
  <svg className="ref-icon" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M3 8.5l3.5 3.5L13 5" />
  </svg>
)

type Dash = { lane: number; end: boolean } // WIP/stash connector passing through (end: terminates at this row's dot)

// The refs gutter is its own zone, not part of the row: chips answer for
// themselves and blank space in it does nothing — same rule the click handler
// on it already follows, so a right-click beside a chip can't open the row's menu.
const NO_TRACKING: Tracking = {}

const inert = (e: ReactMouseEvent) => {
  e.preventDefault()
  e.stopPropagation()
}

// active-branch emphasis: trail segments thicker, everything else translucent;
// plain stroke when there's no trail (HEAD not in the loaded commits)
const emph = (mode: boolean, on: boolean) =>
  mode ? (on ? { strokeWidth: 3 } : { strokeWidth: 2, strokeOpacity: 0.4 }) : { strokeWidth: 2 }

export function GraphCell({ row, width, avatarUrl, label, clipId, dashes, trail, tooltip }: {
  row: LaneRow
  width: number
  avatarUrl: string | null
  label: string | null // author initials; null = merge commit → plain dot
  clipId: string
  dashes: Dash[]
  trail: TrailRow | null
  tooltip?: string
}) {
  const x = (l: number) => l * COL + COL / 2
  const mid = ROW / 2
  const cx = x(row.lane)
  const c = color(row.lane)
  return (
    <svg width={width} height={ROW} className="graph-cell">
      {dashes.map((d, i) => d.end && d.lane !== row.lane ? (
        // connector ends here but on a different lane: curve into this row's dot
        <path key={`d${i}`} d={`M ${x(d.lane)} 0 C ${x(d.lane)} ${mid}, ${x(row.lane)} 0, ${x(row.lane)} ${mid}`} stroke={color(d.lane)} strokeWidth="2" fill="none" strokeDasharray="2 3" />
      ) : (
        <line key={`d${i}`} x1={x(d.lane)} y1={0} x2={x(d.lane)} y2={d.end ? mid : ROW} stroke={color(d.lane)} strokeWidth="2" strokeDasharray="2 3" />
      ))}
      {row.through.map(l => <line key={`t${l}`} x1={x(l)} y1={0} x2={x(l)} y2={ROW} stroke={color(l)} {...emph(!!trail, trail?.through === l)} />)}
      {row.incoming.map(l => (
        <path key={`i${l}`} d={`M ${x(l)} 0 C ${x(l)} ${mid}, ${x(row.lane)} 0, ${x(row.lane)} ${mid}`} stroke={color(l)} {...emph(!!trail, trail?.incoming === l)} fill="none" />
      ))}
      {row.outgoing.map(l => (
        <path key={`o${l}`} d={`M ${x(row.lane)} ${mid} C ${x(l)} ${ROW}, ${x(l)} ${mid}, ${x(l)} ${ROW}`} stroke={color(l)} {...emph(!!trail, !!trail?.outgoing && l === row.lane)} fill="none" />
      ))}
      {label === null ? (
        <circle cx={cx} cy={mid} r="4" fill={c}>
          {tooltip && <title>{tooltip}</title>}
        </circle>
      ) : (
        <g>
          {tooltip && <title>{tooltip}</title>}
          {avatarUrl ? (
            <>
              <clipPath id={clipId}>
                <circle cx={cx} cy={mid} r={AV_R} />
              </clipPath>
              <image
                href={avatarUrl}
                x={cx - AV_R}
                y={mid - AV_R}
                width={AV_R * 2}
                height={AV_R * 2}
                clipPath={`url(#${clipId})`}
              />
            </>
          ) : (
            <>
              <circle cx={cx} cy={mid} r={AV_R} fill={c} />
              <text x={cx} y={mid} textAnchor="middle" dominantBaseline="central" fontSize="9" fontWeight="700" fill="#fff">
                {label}
              </text>
            </>
          )}
          <circle cx={cx} cy={mid} r={AV_R} fill="none" stroke={c} strokeWidth="1.5" />
        </g>
      )}
    </svg>
  )
}

const fmtDate = (unix: number) => {
  const secs = Math.floor(Date.now() / 1000) - unix
  if (secs >= 0 && secs < 7 * 86400) {
    if (secs < 60) return 'now'
    if (secs < 3600) return `${Math.floor(secs / 60)}m ago`
    if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`
    return `${Math.floor(secs / 86400)}d ago`
  }
  const d = new Date(unix * 1000)
  // the year only when it isn't this one: "Dec 10" vs "Nov 4, 2025"
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}

function Highlight({ text, q }: { text: string; q?: string }) {
  const parts = q ? splitMatch(text, q) : null
  if (!parts) return text
  // separate boxes so the match can't be ellipsized away; see .hit-pre in styles.css.
  // dir="ltr" isolates the text from .hit-pre's rtl, which exists only to move the cut.
  // The whitespace before the match gets its own box: inside the rtl one, bidi rule L1
  // moves line-final spaces to the left edge, where the cut swallows them.
  const [, pre, gap] = parts[0].match(/^(.*?)(\s*)$/s)!
  return <><span className="hit-pre"><span dir="ltr">{pre}</span></span>{gap && <span className="hit-gap">{gap}</span>}<mark className="hit">{parts[1]}</mark><span className="hit-post">{parts[2]}</span></>
}

// memo: a selection change re-renders only the two rows whose `selected` flipped.
// That holds only while every other prop keeps its identity, see `rowHandlers`.
const CommitRow = memo(function CommitRow({ repo, c, row, width, remotes, tracking, selected, onSelect, dashes, trail, onCheckout, onChipMenu, onRowMenu, held, home, onOpen, hit }: {
  repo: string
  c: Commit
  row: LaneRow
  width: number
  remotes: string[]
  tracking: Tracking
  selected: boolean
  onSelect: (hash: string) => void
  dashes: Dash[]
  trail: TrailRow | null
  onCheckout: (branch: string, fromRemote?: boolean) => void
  onChipMenu: (e: ReactMouseEvent, chip: RefChip, hash: string) => void
  onRowMenu: (e: ReactMouseEvent, hash: string) => void
  held: Map<string, string>
  home: string
  onOpen: (path: string) => void
  hit: { q: string; deep: boolean } | null // set only on rows that match the open search
}) {
  const isMerge = c.parents.length > 1
  const avatarUrl = useAvatar(repo, isMerge ? null : c.email)
  const chips = useMemo(() => parseRefs(c.refs, remotes), [c.refs, remotes])
  const isHead = chips.some(ch => ch.head)
  const why = hit && matchReason(c, hit.q, hit.deep)
  return (
    <div id={`row-${c.hash}`} role="option" aria-selected={selected} className={`row${isMerge ? ' merge' : ''}${selected ? ' selected' : ''}`} onClick={() => onSelect(c.hash)} onContextMenu={e => onRowMenu(e, c.hash)}>
      <span className="refs" onClick={e => e.stopPropagation()} onContextMenu={inert}>
        {/* group wrapper so the chips split the cramped width between themselves —
            without it .ref-line competes for the same free space */}
        <span className="ref-chips">
        {chips.map(chip => {
          const canCheckout = !chip.head && !chip.tag && (chip.local || chip.remote)
          // icon count feeds the chip's flex-basis so every name gets the same
          // number of pixels (see .ref-chip); icons are unshrinkable, so a chip
          // that carries three of them would otherwise lose its whole name first
          const wt = chip.local && !chip.tag ? held.get(chip.name) : undefined
          const [ahead, behind] = (chip.local && !chip.tag && tracking[chip.name]) || [0, 0]
          const nIcons = (chip.head ? 1 : 0) + (chip.tag ? 1 : 0) + (chip.local && !chip.tag ? 1 : 0) + (chip.remote ? 1 : 0) + (wt ? 1 : 0) + (ahead ? 1 : 0) + (behind ? 1 : 0)
          return (
          <span
            key={chip.name}
            className={`ref-chip${chip.head ? ' head' : ''}`}
            style={{ borderColor: color(row.lane), '--n-icons': nIcons } as CSSProperties}
            title={chip.name}
            onDoubleClick={canCheckout ? () => onCheckout(chip.name, !chip.local) : undefined}
            // a chip's menu replaces the row's — without this the row handler
            // fires next and overwrites it with the commit menu
            onContextMenu={e => { e.stopPropagation(); onChipMenu(e, chip, c.hash) }}
          >
            {chip.head && <CheckIcon />}
            <span className="ref-name">{chip.name}</span>
            {/* counts as of the last fetch, like the toolbar's Push/Pull badges */}
            {ahead > 0 && <span className="ref-ahead" title={`${ahead} commit${ahead > 1 ? 's' : ''} to push`}>↑{ahead}</span>}
            {behind > 0 && <span className="ref-behind" title={`${behind} commit${behind > 1 ? 's' : ''} to pull`}>↓{behind}</span>}
            {chip.tag && <TagIcon />}
            {chip.local && !chip.tag && <LocalIcon />}
            {chip.remote && <GithubIcon size={11} className="ref-icon" />}
            {/* checked out in another worktree: jump to its tab. Swallows dblclick and
                contextmenu too, or the chip would also checkout / open its menu */}
            {wt && (
              <button
                className="wt-badge"
                title={`open in ${tilde(wt, home)}`}
                onClick={e => { e.stopPropagation(); onOpen(wt) }}
                onDoubleClick={e => e.stopPropagation()}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation() }}
              >⎇</button>
            )}
          </span>
          )
        })}
        </span>
        {chips.length > 0 && <span className={`ref-line${isHead ? ' head' : ''}`} style={{ background: color(row.lane) }} />}
      </span>
      {chips.length > 0 && (
        // bridge: refs edge → commit dot; svg is left-aligned at the 3px column padding
        <span
          className={`ref-bridge${isHead ? ' head' : ''}`}
          style={{
            background: color(row.lane),
            left: 'calc(8px + var(--refs-w, 120px))',
            width: `min(calc(8px + 3px + ${row.lane * COL + COL / 2 - (isMerge ? 4 : AV_R)}px), calc(8px + var(--graph-col-w, 90px)))`,
          }}
        />
      )}
      <span className="graph-col">
        <GraphCell row={row} width={width} avatarUrl={avatarUrl} label={isMerge ? null : initials(c.author)} clipId={`av-${c.hash.slice(0, 12)}`} dashes={dashes} trail={trail} tooltip={c.author} />
      </span>
      <span className="subject" title={c.subject}><Highlight text={c.subject} q={hit?.q} /></span>
      {why && <span className="match-why" title={why}>{why}</span>}
      <span className="date">{fmtDate(c.date)}</span>
      <span className="hash">{c.hash.slice(0, 7)}</span>
    </div>
  )
})

// stash node at its chronological row, drawn on a lane free of solid traffic
// across its whole dotted span (GitKraken-style); lanes crossing the insertion
// row's top edge (incoming ∪ through) continue solid through this row
function StashRow({ s, lane, passRow, width, dashes, trailLane, selected, onSelect, onMenu }: {
  s: StashEntry
  lane: number // display lane (where the square and connector sit)
  passRow: LaneRow // the commit row this stash was inserted above
  width: number
  dashes: Dash[] // WIP/other-stash connectors passing through this row
  trailLane: number | null // active-branch line crossing this row (null = no trail)
  selected: boolean
  onSelect: () => void
  onMenu: (e: ReactMouseEvent) => void
}) {
  const x = (l: number) => l * COL + COL / 2
  const sx = x(lane)
  const sc = color(lane)
  const solids = [...new Set([...passRow.incoming, ...passRow.through])]
  return (
    <div id={`row-${s.hash}`} role="option" aria-selected={selected} className={`row stash${selected ? ' selected' : ''}`} onClick={onSelect} onContextMenu={onMenu}>
      <span className="refs" onClick={e => e.stopPropagation()} onContextMenu={inert} />
      <span className="graph-col">
        <svg width={width} height={ROW} className="graph-cell">
          {solids.map(l => (
            <line key={l} x1={x(l)} y1={0} x2={x(l)} y2={ROW} stroke={color(l)} {...emph(trailLane !== null, l === trailLane)} />
          ))}
          {dashes.map((d, i) => !solids.includes(d.lane) && (
            <line key={`d${i}`} x1={x(d.lane)} y1={0} x2={x(d.lane)} y2={ROW} stroke={color(d.lane)} strokeWidth="2" strokeDasharray="2 3" />
          ))}
          <line x1={sx} y1={ROW / 2 + AV_R + 1} x2={sx} y2={ROW} stroke={sc} strokeWidth="2" strokeDasharray="2 3" />
          <rect x={sx - AV_R} y={ROW / 2 - AV_R} width={AV_R * 2} height={AV_R * 2} rx="4" fill="var(--bg-panel)" stroke={sc} strokeWidth="1.5" strokeDasharray="3 3" />
          {/* inbox-tray glyph */}
          <g transform={`translate(${sx}, ${ROW / 2})`} stroke={sc} strokeWidth="1.3" fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d="M -4.5 0 v 3.5 h 9 v -3.5" />
            <path d="M -4.5 0 h 2.5 l 1 1.5 h 2 l 1 -1.5 h 2.5" />
            <path d="M -3 -2 l 3 -2 l 3 2" />
          </g>
        </svg>
      </span>
      <span className="subject" title={s.subject}>{s.subject}</span>
      <span className="date">{fmtDate(s.date)}</span>
      <span className="hash">{s.hash.slice(0, 7)}</span>
    </div>
  )
}

function GraphView({ repo, commits, status, remotes, tracking, onLanes, stashes, githubUrl, selection, onSelect, onLoadMore, hasMore, onBusy, held, home, onOpen, search }: {
  repo: string
  commits: Commit[]
  status: StatusEntry[]
  remotes: string[]
  tracking: Tracking
  onLanes: (n: number) => void // lane count of the loaded rows, to size the column
  stashes: StashEntry[]
  githubUrl: string | null
  selection: Selection
  onSelect: (s: Selection) => void
  onLoadMore: () => void
  hasMore: boolean
  onBusy: (p: Promise<unknown>) => void
  held: Map<string, string> // branch → path, for worktrees other than this one
  home: string
  onOpen: (path: string) => void
  search: { q: string; hits: Set<string>; deep: boolean } | null
}) {
  const headIdx = useMemo(() => commits.findIndex(c => c.refs.some(r => r === 'HEAD' || r.startsWith('HEAD -> '))), [commits])
  const headHash = headIdx >= 0 ? commits[headIdx].hash : undefined
  const headBranch = (headIdx >= 0 && commits[headIdx].refs.find(r => r.startsWith('HEAD -> '))?.slice(8)) || null
  // built lazily, on the first menu opened after commits change: no cost per render
  const ancestors = useMemo(() => {
    let set: Set<string> | null | undefined
    return () => (set === undefined ? (set = headAncestors(commits, headIdx)) : set)
  }, [commits, headIdx])
  const showWip = status.length > 0
  // items are built at open time, so the menu itself stays generic — commit and
  // branch menus are a different array through the same openMenu
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const openMenu = (e: ReactMouseEvent, items: MenuItem[]) => {
    e.preventDefault()
    setMenu({ x: e.clientX, y: e.clientY, items })
  }
  // Shift+F10 / the Menu key: the selected row's menu, under its subject
  const openKeyMenu = () => {
    const el = listRef.current?.querySelector('.row.selected')
    if (!el || !selection) return
    const r = (el.querySelector('.subject') ?? el).getBoundingClientRect()
    const stash = selection.kind === 'commit' && stashes.find(s => s.hash === selection.hash)
    const items = selection.kind === 'wip' ? wipItems() : stash ? stashItems(stash) : rowItems(selection.hash)
    setMenu({ x: r.left, y: r.bottom, items })
  }
  const stashApi = (body: object, label: string) =>
    onBusy(api(`/api/stash?repo=${encodeURIComponent(repo)}`, jsonInit('POST', body))
      .catch(err => toastErr(`Stash ${label} failed:\n${(err as Error).message}`)))
  // pop drops the stash too, but its content lands in the worktree where the user
  // can see (and re-stash) it — delete is the one that leaves nothing behind, so
  // it's the only one that confirms
  const stashItems = (s: StashEntry): MenuItem[] => [
    { label: 'Pop stash', onClick: () => stashApi({ hash: s.hash, action: 'pop' }, 'pop') },
    {
      label: 'Delete stash',
      danger: true,
      onClick: () => { if (confirm(`Delete this stash?\n\n${s.subject}`)) stashApi({ hash: s.hash, action: 'drop' }, 'delete') },
    },
  ]
  const wipItems = (): MenuItem[] => [{
    label: 'Stash changes',
    onClick: () => {
      // ponytail: native prompt as the naming dialog; nothing is lost on cancel
      const message = prompt('Stash message', `WIP on ${headBranch ?? 'HEAD'}`)
      if (message === null) return
      stashApi({ action: 'push', message }, 'save')
    },
  }]

  // onBusy refetches on settle; the later fs.watch → SSE refresh is a fingerprint no-op
  const branchPost = (body: object) =>
    api(`/api/branch?repo=${encodeURIComponent(repo)}`, jsonInit('POST', body))
  const branchApi = (body: object, label: string) =>
    onBusy(branchPost(body).catch(err => toastErr(`${label} failed:\n${(err as Error).message}`)))
  const checkout = (branch: string, fromRemote = false) => {
    type CheckoutRes = { diverged?: boolean; remoteRef?: string; ahead?: number; behind?: number; heldBy?: string }
    const post = (body: object) =>
      api<CheckoutRes>(`/api/checkout?repo=${encodeURIComponent(repo)}`, jsonInit('POST', body))
    onBusy(post({ branch, fromRemote })
      .then(r => {
        // git refuses a branch checked out in another worktree; offer that tab instead.
        // ponytail: native confirm as the Open button, like the diverged prompt below
        if (r.heldBy) {
          if (confirm(`'${branch}' is open in another worktree:\n${r.heldBy}\n\nOpen its tab?`)) onOpen(r.heldBy)
          return
        }
        if (!r.diverged) return
        // ponytail: native confirm as the popup; custom modal when it grates
        const ok = confirm(
          `Local '${branch}' differs from ${r.remoteRef} (${r.ahead} ahead, ${r.behind} behind).\n\n` +
          `OK — Reset local to ${r.remoteRef} (uncommitted changes go to a stash)\nCancel — keep everything as is`,
        )
        if (ok) return post({ branch, fromRemote, reset: true })
      })
      .catch(err => toastErr(`Checkout failed:\n${(err as Error).message}`)))
  }
  // preview first: a clean merge proceeds as before, a predicted conflict asks.
  // A failed or unavailable preview (null) never blocks — the operation reports itself.
  const mergeOrRebase = async (action: 'merge' | 'rebase', ref: string) => {
    const { conflicts } = await api<{ conflicts: string[] | null }>(
      `/api/merge-preview?repo=${encodeURIComponent(repo)}&branch=${encodeURIComponent(ref)}`,
    ).catch(() => ({ conflicts: null }))
    // ponytail: native confirm, like checkout's diverged prompt
    if (conflicts?.length && !confirm(conflictPrompt(action, ref, conflicts))) return
    branchApi({ action, branch: ref }, action === 'merge' ? 'Merge' : 'Rebase')
  }
  const commitPost = (body: object) =>
    api(`/api/commit?repo=${encodeURIComponent(repo)}`, jsonInit('POST', body))
  const commitApi = (body: object, label: string) =>
    onBusy(commitPost(body).catch(err => toastErr(`${label} failed:\n${(err as Error).message}`)))
  const newBranchAt = (hash: string) => {
    const name = prompt(`New branch at ${hash.slice(0, 7)}`, '')
    if (name) branchApi({ action: 'create', name, at: hash }, 'Create branch')
  }
  const rowItems = (hash: string): MenuItem[] => commitMenu({
    isHead: hash === headHash,
    current: headBranch,
    canLink: !!githubUrl,
    inHead: ancestors()?.has(hash),
    run: action => {
      const short = hash.slice(0, 7)
      switch (action) {
        case 'checkout':
          if (confirm(`Check out ${short} directly?\n\nHEAD detaches from ${headBranch ?? 'its branch'} — new commits would belong to no branch until you make one.`))
            commitApi({ action: 'checkout', hash }, 'Checkout')
          return
        case 'cherry-pick': return void commitApi({ action: 'cherry-pick', hash }, 'Cherry-pick')
        case 'revert': return void commitApi({ action: 'revert', hash }, 'Revert')
        case 'branch': return newBranchAt(hash)
        case 'tag': {
          const name = prompt(`New tag at ${short}`, '')
          if (name) commitApi({ action: 'tag', hash, name }, 'Create tag')
          return
        }
        case 'reset-soft': return void commitApi({ action: 'reset', hash, mode: 'soft' }, 'Reset')
        case 'reset-mixed': return void commitApi({ action: 'reset', hash, mode: 'mixed' }, 'Reset')
        case 'reset-hard':
          if (confirm(`Reset ${headBranch} to ${short} and discard changes?\n\nCommits after ${short} leave the branch (reflog keeps them). Uncommitted work goes to a stash first.`))
            commitApi({ action: 'reset', hash, mode: 'hard' }, 'Reset')
          return
        case 'copySha': return copyText(hash, 'commit hash')
        case 'copyLink': return copyText(`${githubUrl}/commit/${hash}`, 'link')
      }
    },
  })
  const chipItems = (chip: RefChip, hash: string): MenuItem[] => branchMenu(chip, {
    current: headBranch,
    hasRemote: remotes.length > 0,
    canLink: !!githubUrl,
    merged: ancestors()?.has(hash),
    run: action => {
      switch (action) {
        case 'checkout': return checkout(chip.name, !chip.local)
        case 'pull': return void branchApi({ action: 'pull' }, 'Pull')
        case 'push': return void branchApi({ action: 'push' }, 'Push')
        case 'merge': return void mergeOrRebase('merge', chipRef(chip))
        case 'rebase': return void mergeOrRebase('rebase', chipRef(chip))
        case 'upstream': {
          const upstream = prompt(`Track which remote branch?`, `${remotes[0] ?? 'origin'}/${chip.name}`)
          if (upstream) branchApi({ action: 'upstream', branch: chip.name, upstream }, 'Set upstream')
          return
        }
        case 'create': return newBranchAt(hash)
        case 'rename': {
          const name = prompt(`Rename ${chip.name} to`, chip.name)
          if (name && name !== chip.name) branchApi({ action: 'rename', branch: chip.name, name }, 'Rename')
          return
        }
        case 'delete': {
          if (!confirm(`Delete branch ${chip.name}?`)) return
          const del = (force = false) => branchPost({ action: 'delete', branch: chip.name, force })
          // git's -d refuses unmerged work; forcing past that is a second, explicit decision
          onBusy(del()
            .catch((err: Error) => {
              if (!/not fully merged/.test(err.message)) throw err
              if (confirm(`${chip.name} is not fully merged.\n\nDelete anyway? Its commits stay reachable only through the reflog.`)) return del(true)
            })
            .catch((err: Error) => toastErr(`Delete branch failed:\n${err.message}`)))
          return
        }
        case 'deleteTag':
          // no unmerged-work dance: deleting a tag only drops the label, and unlike a
          // branch git never refuses it — one confirm is the whole safety net
          if (confirm(`Delete tag ${chip.name}?\n\nThe local tag only — a tag already pushed stays on the remote.`))
            branchApi({ action: 'deleteTag', tag: chip.name }, 'Delete tag')
          return
        case 'copyName': return copyText(chip.name, chip.tag ? 'tag name' : 'branch name')
        case 'copyLink': return copyText(`${githubUrl}/${chip.tag ? 'releases/tag' : 'tree'}/${chip.name}`, 'link')
      }
    },
  })

  // pin HEAD's branch to lane 0 and reserve one lane per dotted connector
  // anchored to it (WIP, then HEAD-based stashes) — each runs straight down
  // into the checked-out branch, GitKraken-style, instead of routing around
  const nDotted = (showWip ? 1 : 0) + stashes.filter(s => s.parent === headHash).length
  const reserve = headHash && nDotted > 0 ? headHash : undefined
  const { rows, maxLanes } = useMemo(() => layout(commits, reserve, nDotted), [commits, reserve, nDotted])
  const trail = useMemo(() => activeTrail(commits, rows, headIdx), [commits, rows, headIdx])
  const wipLane = 0 // reserved above
  const hx = COL / 2
  const hc = color(0)

  // stash placement: chronological slot in the (roughly date-descending) topo list,
  // dotted connector running down a lane free of solid traffic, curving into the base row
  const placements = useMemo(() => {
    const byRow = new Map<number, { s: StashEntry; endIdx: number; lane: number }[]>()
    const spans: { lane: number; from: number; to: number }[] =
      showWip && headIdx >= 0 ? [{ lane: wipLane, from: 0, to: headIdx }] : []
    let lanes = showWip && headIdx >= 0 ? Math.max(maxLanes, wipLane + 1) : maxLanes
    for (const s of stashes) {
      const endIdx = commits.findIndex(c => c.hash === s.parent)
      if (endIdx < 0) continue
      let insertIdx = commits.findIndex(c => c.date <= s.date)
      if (insertIdx < 0 || insertIdx > endIdx) insertIdx = endIdx // never below its base
      const taken = spans.filter(t => t.from <= endIdx && insertIdx <= t.to).map(t => t.lane)
      const { idx, lane } = stashSlot(rows, insertIdx, endIdx, taken, maxLanes)
      spans.push({ lane, from: idx, to: endIdx })
      lanes = Math.max(lanes, lane + 1)
      byRow.set(idx, [...(byRow.get(idx) ?? []), { s, endIdx, lane }])
    }
    return { byRow, lanes }
  }, [commits, rows, stashes, maxLanes, showWip, headIdx, wipLane])
  const width = Math.max(placements.lanes, 1) * COL
  useEffect(() => onLanes(Math.max(placements.lanes, 1)), [placements.lanes, onLanes])

  // Keyboard navigation. The listener is on the window, like RepoView's `r` and ⌘J,
  // so the arrows work without clicking into the list first — but only while the
  // graph is what the user last touched: focus inside the diff or the commit panel
  // leaves the arrows to that pane's own scrolling. Nothing focused is the graph.
  const listRef = useRef<HTMLDivElement>(null)
  const order = useMemo(() => rowOrder(commits, placements.byRow, showWip), [commits, placements, showWip])
  // Listed in shortcuts.ts for the Settings dialog — change one, change both.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t !== document.body && !t.closest?.('.graphview')) return
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault()
        return live.current.openKeyMenu()
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return // ⌘↓ is "scroll to bottom"
      const next = step(order.length, order.findIndex(o => sameRow(o, selection)), e.key)
      if (next === null) return // no move: let the browser scroll instead
      e.preventDefault()
      onSelect(order[next])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [order, selection, onSelect])
  // follow the selection when a key moves it off screen; 'nearest' leaves an
  // already-visible row where it is, so this is a no-op for clicks
  useEffect(() => {
    listRef.current?.querySelector('.row.selected')?.scrollIntoView({ block: 'nearest' })
  }, [selection])
  // dotted overlays crossing commit row i: WIP → HEAD, plus each stash span insertIdx..endIdx
  // memoized per row, not built inline: a fresh array per render would defeat CommitRow's memo
  const dashRows = useMemo(() => commits.map((_, i): Dash[] => {
    const out: Dash[] = showWip && headIdx >= 0 && i <= headIdx ? [{ lane: wipLane, end: i === headIdx }] : []
    for (const [insertIdx, list] of placements.byRow) {
      for (const p of list) if (insertIdx <= i && i <= p.endIdx) out.push({ lane: p.lane, end: i === p.endIdx })
    }
    return out
  }), [commits, showWip, headIdx, placements, wipLane])

  // Stable handlers for the memoized rows. The menus and checkout close over render
  // state (selection, headBranch, remotes…), so they're rebuilt each render. Rows get
  // these fixed wrappers instead, which read the latest versions through `live` at call
  // time. Updated in a layout effect, not during render, so a render React throws away
  // can't leave a stale closure behind.
  const live = useRef({ selection, onSelect, openMenu, openKeyMenu, rowItems, chipItems, checkout, onOpen })
  useLayoutEffect(() => { live.current = { selection, onSelect, openMenu, openKeyMenu, rowItems, chipItems, checkout, onOpen } })
  const rowHandlers = useMemo(() => ({
    select: (hash: string) => {
      const { selection, onSelect } = live.current
      onSelect(selection?.kind === 'commit' && selection.hash === hash ? null : { kind: 'commit', hash })
    },
    checkout: (branch: string, fromRemote?: boolean) => live.current.checkout(branch, fromRemote),
    chipMenu: (e: ReactMouseEvent, chip: RefChip, hash: string) => live.current.openMenu(e, live.current.chipItems(chip, hash)),
    rowMenu: (e: ReactMouseEvent, hash: string) => live.current.openMenu(e, live.current.rowItems(hash)),
    open: (path: string) => live.current.onOpen(path),
  }), [])
  // dotted overlays crossing the stash row at list position k above commit row i:
  // WIP → HEAD, plus stash spans whose row sits higher and whose base lies at/below i
  const stashDashesFor = (i: number, k: number): Dash[] => {
    const out: Dash[] = showWip && headIdx >= 0 && i <= headIdx ? [{ lane: wipLane, end: false }] : []
    for (const [insertIdx, list] of placements.byRow) {
      list.forEach((p, j) => {
        if (p.endIdx >= i && (insertIdx < i || (insertIdx === i && j < k))) out.push({ lane: p.lane, end: false })
      })
    }
    return out
  }

  return (
    // A listbox the window-level arrows already drive (see onKey): tabIndex puts it in
    // the Tab order and makes a row click focus it, aria-activedescendant names the
    // selected row to screen readers. The Menu key's own contextmenu event lands here,
    // on the list rather than a row, so it opens the selected row's menu.
    <div
      className="graphview"
      ref={listRef}
      role="listbox"
      aria-label="Commits"
      tabIndex={0}
      aria-activedescendant={selection ? (selection.kind === 'wip' ? 'row-wip' : `row-${selection.hash}`) : undefined}
      onContextMenu={e => { if (e.target === e.currentTarget) { e.preventDefault(); openKeyMenu() } }}
    >
      {showWip && (
        <div
          id="row-wip"
          role="option"
          aria-selected={selection?.kind === 'wip'}
          className={`row wip${selection?.kind === 'wip' ? ' selected' : ''}`}
          onClick={() => onSelect(selection?.kind === 'wip' ? null : { kind: 'wip' })}
          onContextMenu={e => openMenu(e, wipItems())}
        >
          <span className="refs" onClick={e => e.stopPropagation()} onContextMenu={inert} />
          <span className="graph-col">
            <svg width={width} height={ROW} className="graph-cell">
              {/* stash connectors don't reach the WIP row — it sits above them */}
              {headIdx >= 0 && <line x1={hx} y1={ROW / 2 + AV_R + 1} x2={hx} y2={ROW} stroke={hc} strokeWidth="2" strokeDasharray="2 3" />}
              <circle cx={hx} cy={ROW / 2} r={AV_R} fill="none" stroke={hc} strokeWidth="1.5" strokeDasharray="3 3" />
            </svg>
          </span>
          <span className="subject">{status.length} uncommitted change{status.length > 1 ? 's' : ''}</span>
        </div>
      )}
      {commits.map((c, i) => {
        const rowStashes = placements.byRow.get(i)
        return (
          <Fragment key={c.hash}>
            {rowStashes?.map((p, k) => (
              <StashRow
                key={p.s.hash}
                s={p.s}
                lane={p.lane}
                passRow={rows[i]}
                width={width}
                dashes={stashDashesFor(i, k)}
                trailLane={trail ? (trail[i].through >= 0 ? trail[i].through : trail[i].incoming) : null}
                selected={selection?.kind === 'commit' && selection.hash === p.s.hash}
                onSelect={() => onSelect(selection?.kind === 'commit' && selection.hash === p.s.hash ? null : { kind: 'commit', hash: p.s.hash })}
                onMenu={e => openMenu(e, stashItems(p.s))}
              />
            ))}
            <CommitRow
              repo={repo}
              c={c}
              row={rows[i]}
              width={width}
              remotes={remotes}
              // only rows with ref chips read it: a push or a commit changes the ahead
              // counts, and that alone must not re-render every row below the chips
              tracking={c.refs.length ? tracking : NO_TRACKING}
              selected={selection?.kind === 'commit' && selection.hash === c.hash}
              onSelect={rowHandlers.select}
              dashes={dashRows[i]}
              trail={trail ? trail[i] : null}
              onCheckout={rowHandlers.checkout}
              onChipMenu={rowHandlers.chipMenu}
              onRowMenu={rowHandlers.rowMenu}
              held={held}
              home={home}
              onOpen={rowHandlers.open}
              hit={search?.hits.has(c.hash) ? search : null}
            />
          </Fragment>
        )
      })}
      {hasMore && <button className="load-more" onClick={onLoadMore}>Load more</button>}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </div>
  )
}

export default memo(GraphView)
