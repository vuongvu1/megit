import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { connect, type AddressInfo } from 'node:net'
import { createApp, isLoopbackOrigin, sameOriginOnly, serveStatic } from './http.ts'

const dist = mkdtempSync(join(tmpdir(), 'megit-http-'))
writeFileSync(join(dist, 'index.html'), '<!doctype html><title>spa</title>')
writeFileSync(join(dist, 'app.js'), 'console.log(1)')
mkdirSync(join(dist, 'assets'))
writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(2)')

const app = createApp()
app.use(sameOriginOnly)
app.use((req, res, next) => {
  if (req.headers['x-block']) {
    res.status(403).json({ error: 'blocked' })
    return
  }
  next()
})
app.get('/api/echo', (req, res) => res.json({ query: req.query }))
app.post('/api/echo', (req, res) => res.json({ body: req.body }))
app.put('/api/echo', (req, res) => res.json({ ok: true }))
app.delete('/api/echo', (req, res) => res.json({ ok: true }))
app.get('/api/guarded', (req, res, next) => { if (req.query.pass) next(); else res.status(400).json({ error: 'nope' }) }, (_req, res) => res.json({ reached: true }))
app.get('/api/boom', () => { throw new Error('kaboom') })
app.get('/api/reject', async () => { throw Object.assign(new Error('conflict'), { status: 409 }) })
app.fallback(serveStatic(dist))

const server = app.listen(0, '127.0.0.1')
let base = ''

const url = () => `http://127.0.0.1:${(server.address() as AddressInfo).port}`

// the bind can win the race against vitest's first hook, and 'listening' never
// fires twice — check the flag before waiting on the event
beforeAll(() => server.listening
  ? void (base = url())
  : new Promise<void>(ok => server.on('listening', () => { base = url(); ok() })))
afterAll(() => new Promise<void>(ok => { server.close(() => ok()) }))

describe('routing', () => {
  it('dispatches by method and exact path', async () => {
    for (const method of ['PUT', 'DELETE']) {
      const res = await fetch(`${base}/api/echo`, { method })
      expect(await res.json()).toEqual({ ok: true })
    }
  })

  it('parses the query string', async () => {
    const res = await fetch(`${base}/api/echo?repo=/tmp/x&limit=5`)
    expect(await res.json()).toEqual({ query: { repo: '/tmp/x', limit: '5' } })
  })

  it('runs middleware first and stops when it responds', async () => {
    const res = await fetch(`${base}/api/echo`, { headers: { 'x-block': '1' } })
    expect(res.status).toBe(403)
  })

  it('stops a route chain when a guard does not call next', async () => {
    expect((await fetch(`${base}/api/guarded`)).status).toBe(400)
    expect(await (await fetch(`${base}/api/guarded?pass=1`)).json()).toEqual({ reached: true })
  })

  it('turns a thrown handler into a 500 instead of crashing the process', async () => {
    const res = await fetch(`${base}/api/boom`)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'kaboom' })
  })

  it('honours a status carried on the error', async () => {
    expect((await fetch(`${base}/api/reject`)).status).toBe(409)
  })
})

describe('isLoopbackOrigin', () => {
  it('accepts loopback origins on any port and scheme', () => {
    for (const o of ['http://localhost:3411', 'http://127.0.0.1:4000', 'https://127.0.0.1', 'http://[::1]:4000'])
      expect(isLoopbackOrigin(o), o).toBe(true)
  })

  it('refuses look-alike hosts, opaque origins and other schemes', () => {
    for (const o of ['http://127.0.0.1.evil.example', 'http://localhost.evil.example:3411', 'https://evil.example', 'null', 'file://', ''])
      expect(isLoopbackOrigin(o), o).toBe(false)
  })
})

describe('sameOriginOnly', () => {
  // A cross-site page can't read our responses, but a form or a text/plain fetch is a
  // CORS "simple" request: the browser sends it without a preflight, Host is
  // 127.0.0.1 so the Host pin passes, and the route's side effect happens anyway.
  const send = (method: string, origin?: string, contentType = 'application/json') =>
    fetch(`${base}/api/echo`, {
      method,
      headers: { 'content-type': contentType, ...(origin ? { origin } : {}) },
      ...(method === 'GET' ? {} : { body: '{}' }),
    }).then(r => r.status)

  it('refuses a write from another origin, whatever the content type', async () => {
    expect(await send('POST', 'https://evil.example')).toBe(403)
    expect(await send('POST', 'https://evil.example', 'text/plain')).toBe(403)
    expect(await send('PUT', 'https://evil.example')).toBe(403)
    expect(await send('DELETE', 'https://evil.example')).toBe(403)
  })

  it('refuses a write from an opaque origin (sandboxed frame, file://)', async () => {
    expect(await send('POST', 'null')).toBe(403)
  })

  it('lets the UI write: its own origin, or the Vite dev server proxying to us', async () => {
    expect(await send('POST', 'http://127.0.0.1:3411')).toBe(200)
    expect(await send('POST', 'http://localhost:4000')).toBe(200)
  })

  it('lets a local non-browser client write: no Origin header at all', async () => {
    expect(await send('POST')).toBe(200)
  })

  it('leaves reads alone: a cross-origin page cannot see the response', async () => {
    expect(await send('GET', 'https://evil.example')).toBe(200)
  })
})

describe('body', () => {
  const post = (init: RequestInit) => fetch(`${base}/api/echo`, { method: 'POST', ...init })

  it('parses a JSON body', async () => {
    const res = await post({ headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 1 }) })
    expect(await res.json()).toEqual({ body: { a: 1 } })
  })

  it('leaves the body empty for a non-JSON content type', async () => {
    const res = await post({ headers: { 'content-type': 'text/plain' }, body: 'a=1' })
    expect(await res.json()).toEqual({ body: {} })
  })

  it('rejects malformed JSON with a 400', async () => {
    const res = await post({ headers: { 'content-type': 'application/json' }, body: '{oops' })
    expect(res.status).toBe(400)
  })

  it('rejects a body over the 10mb cap', async () => {
    // the cap exists so one request can't buffer the process out of memory
    const body = JSON.stringify({ big: 'x'.repeat(11 * 1024 * 1024) })
    await expect(
      post({ headers: { 'content-type': 'application/json' }, body }).then(r => r.status),
    ).resolves.toBe(413)
  })

  // The 413 is only useful if the client actually receives it. Answering while an
  // upload is still in flight closes the socket with a TCP reset, and a reset may
  // discard the response with it — the client then sees ECONNRESET (or EPIPE on
  // its next write) and no status. Raw socket because fetch hides the distinction:
  // it reports both a clean close and a reset as "fetch failed".
  it('delivers the 413 on a clean close, not a reset', async () => {
    const TOTAL = 12 * 1024 * 1024
    const outcome = await new Promise<{ how: string; status: string }>(resolve => {
      let received = ''
      let sent = 0
      let settled = false
      const finish = (v: { how: string; status: string }) => { if (!settled) { settled = true; resolve(v) } }
      const sock = connect((server.address() as AddressInfo).port, '127.0.0.1', () => {
        sock.write(`POST /api/echo HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: ${TOTAL}\r\n\r\n`)
        // exactly Content-Length bytes: overshooting makes node parse the excess
        // as a second request and answer its own 400
        const pump = () => {
          while (sent < TOTAL && !sock.destroyed) {
            const n = Math.min(256 * 1024, TOTAL - sent)
            sent += n
            if (!sock.write(Buffer.alloc(n, 'x'))) return
          }
        }
        sock.on('drain', pump)
        pump()
      })
      sock.on('data', d => { received += d.toString() })
      sock.on('end', () => finish({ how: 'fin', status: received.split('\r\n')[0] }))
      sock.on('error', e => finish({ how: 'reset', status: (e as NodeJS.ErrnoException).code ?? 'error' }))
    })
    expect(outcome).toEqual({ how: 'fin', status: 'HTTP/1.1 413 Payload Too Large' })
  })
})

describe('static', () => {
  it('serves a file with its content type', async () => {
    const res = await fetch(`${base}/app.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/javascript/)
    expect(await res.text()).toBe('console.log(1)')
  })

  it('serves index.html at the root and for unknown client routes', async () => {
    for (const path of ['/', '/settings/deep']) {
      expect(await (await fetch(base + path)).text()).toContain('spa')
    }
  })

  it('404s an unknown /api path instead of falling back to the SPA', async () => {
    const res = await fetch(`${base}/api/nope`)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not found' })
  })

  it('answers a matching If-None-Match with 304', async () => {
    const etag = (await fetch(`${base}/app.js`)).headers.get('etag')!
    expect(etag).toBeTruthy()
    const res = await fetch(`${base}/app.js`, { headers: { 'if-none-match': etag } })
    expect(res.status).toBe(304)
  })

  it('marks hashed /assets/ immutable, and nothing else', async () => {
    expect((await fetch(`${base}/assets/index-abc123.js`)).headers.get('cache-control')).toMatch(/immutable/)
    expect((await fetch(`${base}/app.js`)).headers.get('cache-control')).toBeNull()
    expect((await fetch(`${base}/`)).headers.get('cache-control')).toBeNull()
  })

  it('refuses a percent-encoded traversal out of the served directory', async () => {
    // %2e%2e%2f survives URL parsing and only decodes inside the handler — the
    // join()+prefix check is what stops it reaching the filesystem
    const res = await fetch(`${base}/%2e%2e%2f%2e%2e%2fetc/passwd`)
    expect(res.status).toBe(403)
  })
})
