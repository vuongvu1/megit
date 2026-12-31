import { useEffect, useState } from 'react'
import { api } from './api'
import { useSetting } from './settingsStore'

// The only external host the client contacts:
//
//   gravatar.com/avatar/<sha256 of email> — fallback portrait, ?d=404 so a miss
//                                           is a 404 and never a tracking pixel
//
// GitHub avatar URLs also render here, but the server resolves them (see
// server/avatars.ts). Both paths are gated on the "author avatars" setting
// below, and the hash is computed locally — the email itself never leaves.
// See SECURITY.md, "Threat model".

// email -> avatar URL, or null when nothing resolves (fall back to initials)
const cache = new Map<string, string | null>()
const pending = new Map<string, Promise<string | null>>()

const loads = (url: string) =>
  new Promise<boolean>(resolve => {
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })

// Gravatar misses, by hash, kept for a week across reloads. Each miss is a 404 the
// console logs whatever we do (an <img> error can't be silenced), so asking again on
// every reload buried real errors under one line per author, and cost a request each.
const MISS_KEY = 'megit-avatar-miss'
const MISS_TTL = 7 * 864e5
const misses: Record<string, number> = (() => {
  try { return JSON.parse(localStorage.getItem(MISS_KEY) ?? '{}') } catch { return {} }
})()

async function gravatar(email: string): Promise<string | null> {
  const bytes = new TextEncoder().encode(email.trim().toLowerCase())
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
  if (Date.now() - (misses[hex] ?? 0) < MISS_TTL) return null
  const url = `https://gravatar.com/avatar/${hex}?d=404&s=48`
  if (await loads(url)) return url
  // an <img> can't tell a 404 from no network, so a miss only counts while online.
  // ponytail: onLine misses captive portals and dead DNS (a week of initials then)
  if (!navigator.onLine) return null
  const now = Date.now()
  misses[hex] = now
  for (const k in misses) if (now - misses[k] >= MISS_TTL) delete misses[k]
  localStorage.setItem(MISS_KEY, JSON.stringify(misses))
  return null
}

// GitHub profile photo (server-resolved) -> gravatar -> null (initials)
async function probe(repo: string, email: string): Promise<string | null> {
  try {
    const { url } = await api<{ url: string | null }>(
      `/api/avatar?repo=${encodeURIComponent(repo)}&email=${encodeURIComponent(email)}`,
    )
    if (url && (await loads(url))) return url
  } catch {
    // server unreachable or errored — fall through to gravatar
  }
  return gravatar(email)
}

export function useAvatar(repo: string, email: string | null): string | null {
  // Off means no request at all, not a hidden image: this is the only outbound
  // traffic megit makes, and initials are already the fallback downstream.
  const avatars = useSetting('avatars')
  const [url, setUrl] = useState(() => (email ? cache.get(email) ?? null : null))
  useEffect(() => {
    if (!email || !avatars) return
    if (cache.has(email)) {
      setUrl(cache.get(email)!)
      return
    }
    let live = true
    let p = pending.get(email)
    if (!p) {
      p = probe(repo, email)
      pending.set(email, p)
    }
    p.then(u => {
      cache.set(email, u)
      pending.delete(email)
      if (live) setUrl(u)
    })
    return () => { live = false }
  }, [repo, email, avatars])
  return email && avatars ? url : null
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'
