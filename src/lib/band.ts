/** What devices playing together tell each other, and what to make of it. */
import { clean, newId, type AppData, type SavedGroove, type Setlist, type Song } from './store'
import type { MetroConfig } from './rhythm'
import type { Fx } from './fx'
import type { Strip } from './strip'
import type { Count } from './countin'
import { MAX_PARTS, PART, type Part } from './mixer'

export interface Device { id: string; name: string }
/** `outputs` is null where the browser can't choose one. */
export interface Devices { inputs: Device[]; outputs: Device[] | null }
export interface Channel { strip: Strip; input: string; output: string }
export interface Stuff { songs: Song[]; setlists: Setlist[]; grooves: SavedGroove[] }
export type Msg =
  | { t: 'ping'; a: number }
  | { t: 'pong'; a: number; b: number }
  /** `at` is when the leader's next click falls, on the leader's clock. */
  | { t: 'beat'; playing: boolean; config: MetroConfig; at: number; beat: number; bar: number }
  | { t: 'song'; title: string; body: string }
  | ({ t: 'stuff' } & Stuff)
  /** A player tells the leader who they are, what they allow and how they sound. */
  | ({ t: 'me'; name: string; sound: boolean; record: boolean; fx: Fx; level: number; lag: number | null; live: boolean } & Channel & Devices)
  /** The leader changes a player's sound. A null input or output stays as it is. */
  | { t: 'mix'; fx: Fx; level: number; strip: Strip; input: string | null; output: string | null }
  /** How loud a player's instrument is right now, in dB. */
  | { t: 'peak'; db: number }
  /** Start or stop recording at `at` on the leader's clock, with a count-in if there is one. */
  | { t: 'rec'; id: string; on: boolean; at: number; count: Count | null }
  | Part
  /** A player couldn't record. */
  | { t: 'none'; id: string }

export const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
/** Milliseconds on a clock that doesn't jump while the app is open. */
export const wall = () => performance.timeOrigin + performance.now()

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const devices = (raw: unknown): Device[] => (Array.isArray(raw) ? raw : []).slice(0, 20)
  .flatMap(d => (typeof d?.id === 'string' && typeof d.name === 'string' ? [{ id: d.id.slice(0, 200), name: d.name.slice(0, 100) }] : []))

/** Anything from another device is checked before use. */
export function readMsg(raw: any): Msg | null {
  switch (raw?.t) {
    case 'ping': return num(raw.a) ? { t: 'ping', a: raw.a } : null
    case 'pong': return num(raw.a) && num(raw.b) ? { t: 'pong', a: raw.a, b: raw.b } : null
    case 'beat': return num(raw.at) && num(raw.beat) && num(raw.bar)
      ? { t: 'beat', playing: raw.playing === true, config: clean({ metro: raw.config }).metro, at: raw.at, beat: raw.beat, bar: raw.bar } : null
    case 'song': return typeof raw.title === 'string' && typeof raw.body === 'string' ? { t: 'song', title: raw.title.slice(0, 80), body: raw.body.slice(0, 100000) } : null
    case 'stuff': { const c = clean({ songs: raw.songs, setlists: raw.setlists, grooves: raw.grooves }); return { t: 'stuff', songs: c.songs, setlists: c.setlists, grooves: c.grooves } }
    case 'me': case 'mix': {
      const c = clean({ fx: raw.fx, monitor: raw.level, strip: raw.strip, input: raw.input, output: raw.output })
      return raw.t === 'mix' ? { t: 'mix', fx: c.fx, level: c.monitor, strip: c.strip, input: typeof raw.input === 'string' ? c.input : null, output: typeof raw.output === 'string' ? c.output : null }
        : { t: 'me', name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 30) : '', sound: raw.sound === true, record: raw.record === true, fx: c.fx, level: c.monitor, lag: num(raw.lag) && raw.lag >= 0 && raw.lag <= 700 ? raw.lag : null,
          live: raw.live === true, strip: c.strip, input: c.input, output: c.output, inputs: devices(raw.inputs), outputs: Array.isArray(raw.outputs) ? devices(raw.outputs) : null }
    }
    case 'peak': return num(raw.db) ? { t: 'peak', db: Math.max(-100, Math.min(20, raw.db)) } : null
    case 'rec': return typeof raw.id === 'string' && num(raw.at) ? { t: 'rec', id: raw.id.slice(0, 20), on: raw.on === true, at: raw.at,
      count: raw.count?.metro && ['in', 'all', 'shown'].includes(raw.count.click) ? { metro: clean({ metro: raw.count.metro }).metro, click: raw.count.click } : null } : null
    case 'none': return typeof raw.id === 'string' ? { t: 'none', id: raw.id.slice(0, 20) } : null
    case 'part': {
      const data = raw.data instanceof ArrayBuffer ? new Uint8Array(raw.data) : raw.data instanceof Uint8Array ? raw.data : null
      const ok = typeof raw.id === 'string' && Number.isInteger(raw.i) && Number.isInteger(raw.n) && raw.i >= 0 && raw.i < raw.n && raw.n <= MAX_PARTS && data && data.length <= PART
      return ok ? { t: 'part', id: raw.id.slice(0, 20), i: raw.i, n: raw.n, data: data! } : null
    }
    default: return null
  }
}

/** Leader clock minus mine. `a` and `c` are my send and receive times, `b` the leader's reply time. */
export function bestOffset(pings: { a: number; b: number; c: number }[]): number {
  const best = pings.reduce((x, y) => (y.c - y.a < x.c - x.a ? y : x))
  return best.b - (best.a + best.c) / 2
}

/** Adds what another device sent. Nothing already here is changed. */
export function merge(data: AppData, got: Stuff): { patch: Stuff; added: Stuff } {
  const body = (x: object) => JSON.stringify({ ...x, id: '' })
  const add = <T extends { id: string }>(mine: T[], theirs: T[]) => {
    const out = [...mine], added: T[] = [], became = new Map<string, string>()
    for (const x of theirs) {
      const same = out.find(y => body(y) === body(x))
      if (same) { became.set(x.id, same.id); continue }
      const item = out.some(y => y.id === x.id) ? { ...x, id: newId() } : x
      became.set(x.id, item.id); out.push(item); added.push(item)
    }
    return { out, added, became }
  }
  const songs = add(data.songs, got.songs)
  const setlists = add(data.setlists, got.setlists.map(s => ({ ...s, songs: s.songs.map(id => songs.became.get(id) ?? id) })))
  const grooves = add(data.grooves, got.grooves)
  return { patch: { songs: songs.out, setlists: setlists.out, grooves: grooves.out }, added: { songs: songs.added, setlists: setlists.added, grooves: grooves.added } }
}

export const summary = (s: Stuff) => ([[s.songs.length, 'song'], [s.setlists.length, 'setlist'], [s.grooves.length, 'groove']] as const)
  .filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ')
