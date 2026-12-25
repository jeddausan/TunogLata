/** Connects devices through a 6-digit code. PeerJS introduces them; no account, key or database. */
import { newCode, readMsg, type Msg } from './band'

export interface Link { code: string; /** Without `to`, the leader sends to everyone. */ send: (m: Msg, to?: string) => void; close: () => void; /** Leader only: live sound to one player, answered with theirs. */ call?: (to: string, out: MediaStream) => Promise<MediaStream> }
export interface Events { message: (m: Msg, reply: (m: Msg) => void, from: string) => void; /** Devices connected to this one. */ count: (n: number, ids: string[]) => void; lost: () => void; /** Follower only: makes the stream that repeats the leader's sound. */ echo?: () => { stream: MediaStream; hear: (s: MediaStream) => void; close: () => void } }

const NOBODY = 'No device is showing that code. Check it and try again.'
const OFFLINE = 'Can’t reach the pairing service. Check your internet connection and try again.'
const BLOCKED = 'The two devices couldn’t connect. Put them on the same Wi-Fi and try again.'
const QUIET = 30_000
/** Tells how long this app was asleep between two checks, so that time isn't counted against the others. */
export function sleepWatch(every: number, now = Date.now) {
  let last = now()
  return () => { const gap = now() - last - every; last += gap + every; return gap > every ? gap : 0 }
}

/** Only for tests: a pairing server on this computer. */
const LOCAL: string = import.meta.env.VITE_SYNC_SERVER ?? ''
const options = () => (LOCAL ? { host: LOCAL.split(':')[0], port: Number(LOCAL.split(':')[1]), path: '/', secure: false } : {})
const name = (code: string) => `tunoglata-${code}`

/** Asks the receiving end to hold sound as briefly as it can. */
function hurry(call: import('peerjs').MediaConnection) {
  for (const r of call.peerConnection?.getReceivers() ?? []) try { Object.assign(r, { jitterBufferTarget: 0, playoutDelayHint: 0 }) } catch { /* not supported */ }
}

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
  const slept = sleepWatch(5000)
  const prune = setInterval(() => { const away = slept(); for (const [c, at] of seen) if (away) seen.set(c, at + away); else if (Date.now() - at > QUIET) drop(c) }, 5000)
  return {
    code,
    send: (m, to) => { for (const c of seen.keys()) if (!to || c.peer === to) void c.send(m) },
    close: () => { clearInterval(prune); seen.clear(); peer.destroy() },
    call: (to, out) => new Promise((ok, no) => {
      const call = peer.call(to, out)
      const limit = setTimeout(() => { call.close(); no(new Error('No sound came back. Try again.')) }, 15000)
      call.on('stream', s => { clearTimeout(limit); hurry(call); ok(s) })
      call.on('error', () => { clearTimeout(limit); no(new Error('The sound connection failed.')) })
    }),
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
    peer.on('call', call => {
      // Only the leader is answered. The sound is sent straight back and never played here.
      if (call.peer !== name(code) || !on.echo) return
      const back = on.echo()
      call.answer(back.stream)
      call.on('stream', s => { hurry(call); back.hear(s) })
      call.on('close', back.close)
    })
    peer.on('open', () => {
      const c = peer.connect(name(code), { reliable: true })
      c.on('open', () => {
        joined = true; heard = Date.now(); clearTimeout(limit)
        const slept = sleepWatch(5000)
        watch = setInterval(() => { const away = slept(); if (away) heard += away; else if (Date.now() - heard > QUIET) lost() }, 5000)
        ok({ code, send: m => void c.send(m), close })
      })
      c.on('data', raw => { const m = readMsg(raw); if (m) { heard = Date.now(); on.message(m, r => void c.send(r), c.peer) } })
      c.on('close', lost); c.on('error', lost)
    })
  })
}
