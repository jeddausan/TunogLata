/** Connects devices through a 6-digit code. PeerJS introduces them; no account, key or database. */
import { newCode, readMsg, type Msg } from './band'

export interface Link { code: string; /** Without `to`, the leader sends to everyone. */ send: (m: Msg, to?: string) => void; close: () => void }
export interface Events { message: (m: Msg, reply: (m: Msg) => void, from: string) => void; /** Devices connected to this one. */ count: (n: number, ids: string[]) => void; lost: () => void }

const NOBODY = 'No device is showing that code. Check it and try again.'
const OFFLINE = 'Can’t reach the pairing service. Check your internet connection and try again.'
const BLOCKED = 'The two devices couldn’t connect. Put them on the same Wi-Fi and try again.'
const QUIET = 30_000

/** Only for tests: a pairing server on this computer. */
const LOCAL: string = import.meta.env.VITE_SYNC_SERVER ?? ''
const options = () => (LOCAL ? { host: LOCAL.split(':')[0], port: Number(LOCAL.split(':')[1]), path: '/', secure: false } : {})
const name = (code: string) => `tunoglata-${code}`

async function makePeer(id?: string) {
  const { Peer } = await import('peerjs')
  return id ? new Peer(id, options()) : new Peer(options())
}

/** The leading device: shows a code and talks to everyone who types it. */
export async function lead(on: Events, tries = 3): Promise<Link> {
  const code = newCode(), peer = await makePeer(name(code))
  await new Promise<void>((ok, no) => {
    const limit = setTimeout(() => no(new Error(OFFLINE)), 15000)
    peer.once('open', () => { clearTimeout(limit); ok() })
    peer.once('error', e => { clearTimeout(limit); no(e) })
  }).catch(async e => {
    peer.destroy()
    if (e.type !== 'unavailable-id' || tries <= 1) throw new Error(OFFLINE)
  })
  if (peer.destroyed) return lead(on, tries - 1) // someone else has that code
  const seen = new Map<import('peerjs').DataConnection, number>()
  const drop = (c: import('peerjs').DataConnection) => { if (seen.delete(c)) { c.close(); on.count(seen.size, [...seen.keys()].map(x => x.peer)) } }
  peer.on('connection', c => {
    c.on('open', () => { seen.set(c, Date.now()); on.count(seen.size, [...seen.keys()].map(x => x.peer)) })
    c.on('data', raw => { const m = readMsg(raw); if (!m || !seen.has(c)) return; seen.set(c, Date.now()); on.message(m, r => void c.send(r), c.peer) })
    c.on('close', () => drop(c)); c.on('error', () => drop(c))
  })
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect() })
  const prune = setInterval(() => { for (const [c, at] of seen) if (Date.now() - at > QUIET) drop(c) }, 5000)
  return {
    code,
    send: (m, to) => { for (const c of seen.keys()) if (!to || c.peer === to) void c.send(m) },
    close: () => { clearInterval(prune); seen.clear(); peer.destroy() },
  }
}

export async function join(code: string, on: Events): Promise<Link> {
  const peer = await makePeer()
  return new Promise((ok, no) => {
    let done = false, heard = Date.now(), watch: ReturnType<typeof setInterval> | undefined
    const close = () => { done = true; clearTimeout(limit); clearInterval(watch); peer.destroy() }
    const fail = (why: string) => { if (!done) { close(); no(new Error(why)) } }
    const limit = setTimeout(() => fail(BLOCKED), 20000)
    const lost = () => { if (!done) { close(); on.lost() } }
    let joined = false
    peer.on('error', e => { if (!joined) fail(e.type === 'peer-unavailable' ? NOBODY : OFFLINE) })
    peer.on('open', () => {
      const c = peer.connect(name(code), { reliable: true })
      c.on('open', () => {
        joined = true; heard = Date.now(); clearTimeout(limit)
        watch = setInterval(() => { if (Date.now() - heard > QUIET) lost() }, 5000)
        ok({ code, send: m => void c.send(m), close })
      })
      c.on('data', raw => { const m = readMsg(raw); if (m) { heard = Date.now(); on.message(m, r => void c.send(r), c.peer) } })
      c.on('close', lost); c.on('error', lost)
    })
  })
}
