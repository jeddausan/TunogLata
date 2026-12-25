import type { Key } from './harmony'

/** The published key and tempo of a song, from GetSongBPM. It has no chords. The service requires a link back to it. */
export interface SongKey { id: string; title: string; artist: string; key: Key | null; bpm: number | null; /** The song's page there. */ page: string }
export const GETSONG = 'https://getsongbpm.com'

const KEY: string = import.meta.env.VITE_GETSONG_KEY ?? ''
export const canFindKeys = KEY !== ''

/** “F♯m” or “Bb” as a key. */
export function readKey(s: unknown): Key | null {
  const m = typeof s === 'string' ? s.trim().match(/^([A-G])([♯#♭b]?)(m?)$/) : null
  if (!m) return null
  const shift = m[2] === '' ? 0 : '♯#'.includes(m[2]) ? 1 : -1
  return { root: ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + shift + 12) % 12, minor: m[3] === 'm' }
}

const text = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 120) : '')
export function fromGetSong(json: any): SongKey[] {
  return (Array.isArray(json?.search) ? json.search : []).map((x: any): SongKey => {
    const bpm = Math.round(Number(x?.tempo))
    return { id: text(x?.id), title: text(x?.title), artist: text(x?.artist?.name), key: readKey(x?.key_of), bpm: bpm >= 30 && bpm <= 300 ? bpm : null, page: text(x?.uri).startsWith(`${GETSONG}/`) ? text(x.uri) : GETSONG }
  }).filter((s: SongKey) => s.id && s.title && (s.key || s.bpm))
}

/** A song handed from the search to another screen. */
export function readSong(s: string): SongKey | null {
  try { const x = JSON.parse(s); return typeof x?.id === 'string' && typeof x.title === 'string' ? x : null } catch { return null }
}

export interface Ask { type: 'song' | 'both'; lookup: string }
/** The service wants title and artist apart, but people type them together: try the likely ways to split them. */
export function lookups(q: string): Ask[] {
  const both = (song: string, artist: string): Ask => ({ type: 'both', lookup: `song:${song} artist:${artist}` })
  const dash = q.trim().split(/\s+[-–—]\s+/)
  if (dash.length === 2 && dash[0] && dash[1]) return [both(dash[1], dash[0]), both(dash[0], dash[1])]
  const w = q.trim().split(/\s+/), join = (a: number, b: number) => w.slice(a, b).join(' '), n = w.length
  const by = q.trim().match(/^(.+)\s+by\s+(.+)$/i)
  const list: Ask[] = [{ type: 'song', lookup: join(0, n) }]
  if (by) list.push(both(by[1], by[2]))
  if (n > 1) list.push(both(join(0, n - 1), join(n - 1, n)))
  if (n > 2) list.push(both(join(0, n - 2), join(n - 2, n)))
  if (n > 1) list.push(both(join(1, n), w[0]))
  return list.slice(0, 4)
}
/** The key goes in the address: from a website the service refuses it as a header. */
export const songUrl = (a: Ask, key: string) => `https://api.getsong.co/search/?api_key=${encodeURIComponent(key)}&type=${a.type}&lookup=${encodeURIComponent(a.lookup)}&limit=6`

export async function findSongs(q: string, signal: AbortSignal, key = KEY): Promise<SongKey[]> {
  for (const a of lookups(q)) {
    const r = await fetch(songUrl(a, key), { signal })
    if (!r.ok) throw new Error(String(r.status))
    const found = fromGetSong(await r.json())
    if (found.length) return found.slice(0, 6)
  }
  return []
}
