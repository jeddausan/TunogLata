/** What devices playing together tell each other, and what to make of it. */
import { clean, newId, type AppData, type SavedGroove, type Setlist, type Song } from './store'
import type { MetroConfig } from './rhythm'

export interface Stuff { songs: Song[]; setlists: Setlist[]; grooves: SavedGroove[] }
export type Msg =
  | { t: 'ping'; a: number }
  | { t: 'pong'; a: number; b: number }
  /** `at` is when the leader's next click falls, on the leader's clock. */
  | { t: 'beat'; playing: boolean; config: MetroConfig; at: number; beat: number; bar: number }
  | { t: 'song'; title: string; body: string }
  | ({ t: 'stuff' } & Stuff)

export const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
/** Milliseconds on a clock that doesn't jump while the app is open. */
export const wall = () => performance.timeOrigin + performance.now()

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Anything from another device is checked before use. */
export function readMsg(raw: any): Msg | null {
  switch (raw?.t) {
    case 'ping': return num(raw.a) ? { t: 'ping', a: raw.a } : null
    case 'pong': return num(raw.a) && num(raw.b) ? { t: 'pong', a: raw.a, b: raw.b } : null
    case 'beat': return num(raw.at) && num(raw.beat) && num(raw.bar)
      ? { t: 'beat', playing: raw.playing === true, config: clean({ metro: raw.config }).metro, at: raw.at, beat: raw.beat, bar: raw.bar } : null
    case 'song': return typeof raw.title === 'string' && typeof raw.body === 'string' ? { t: 'song', title: raw.title.slice(0, 80), body: raw.body.slice(0, 100000) } : null
    case 'stuff': { const c = clean({ songs: raw.songs, setlists: raw.setlists, grooves: raw.grooves }); return { t: 'stuff', songs: c.songs, setlists: c.setlists, grooves: c.grooves } }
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
