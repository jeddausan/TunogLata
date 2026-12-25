/** Multi-track recording: what a track holds, and how takes join together. */
export type Kind = 'bass' | 'guitar' | 'vocals' | 'keys' | 'drums' | 'other'
export const KINDS: { id: Kind; name: string; color: string; icon: string }[] = [
  { id: 'bass', name: 'Bass', color: 'kick', icon: 'M4 20l7-7M11 9l4 4M15 3l6 6-6 6-6-6zM5 15a3 3 0 1 0 4 4' },
  { id: 'guitar', name: 'Acoustic Guitar', color: 'clap', icon: 'M14 10l6-6M18 3l3 3M10 9a4 4 0 0 1 5 5c-1 1-3 1-3 3a4 4 0 1 1-5-5c2 0 2-2 3-3z' },
  { id: 'vocals', name: 'Lead Vocals', color: 'open', icon: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4' },
  { id: 'keys', name: 'Synth Pad / Keys', color: 'kick', icon: 'M3 5h18v14H3zM8 5v14M13 5v14M18 5v14M8 12h0' },
  { id: 'drums', name: 'Drums', color: 'snare', icon: 'M4 9c0-2 3.600-3.500 8-3.500S20 7 20 9s-3.600 3.500-8 3.500S4 11 4 9zM4 9v7c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500V9' },
  { id: 'other', name: 'Track', color: 'hat', icon: 'M4 12h2l2-6 3 12 3-15 3 12 1.500-3H21' },
]
export interface Track { id: string; name: string; kind: Kind; mute: boolean; solo: boolean; volume: number; start: number; blob: Blob | null; pan?: number; bass?: number; mid?: number; treble?: number; lowcut?: boolean; comp?: number; reverb?: number; echo?: number }
export interface Project { id: string; name: string; date: number; master: number; tracks: Track[]; band?: boolean }
/** Band takes are listed in the Band tab. Ones saved before they were marked are known by their name. */
export const isBandTake = (p: Project) => p.band ?? p.name.startsWith('Band take ')

/** How loud a track plays, given every mute and solo. */
export const loudness = (t: Track, all: Track[]) => (t.mute || (all.some(x => x.solo) && !t.solo) ? 0 : t.volume)

/** Puts a new take over the part of a track it covers, keeping the rest. Times are in seconds, sound is one channel. */
export function overdub(old: { start: number; x: Float32Array } | null, take: { start: number; x: Float32Array }, rate: number) {
  if (!old || !old.x.length) return take
  const start = Math.min(old.start, take.start)
  const at = (s: number) => Math.round((s - start) * rate)
  const end = Math.max(at(old.start) + old.x.length, at(take.start) + take.x.length)
  const x = new Float32Array(end)
  x.set(old.x, at(old.start)); x.set(take.x, at(take.start))
  // At each join the old sound fades into the new over a few milliseconds, so there is no click and no gap.
  const n = Math.round(rate * 0.004), a = at(take.start), z = a + take.x.length, was = (k: number) => old.x[k - at(old.start)] ?? 0
  for (const [edge, dir] of [[a, 1], [z, -1]]) for (let i = 0; i < n; i++) { const k = edge + (dir > 0 ? i : -1 - i); if (k > 0 && k < end - 1) x[k] = (x[k] * i + was(k) * (n - i)) / n }
  return { start, x }
}

/** Where to start playing before redoing the part at `from`: three seconds before it, or a counted bar when there is hardly any music to follow. */
export const redoPlan = (from: number, bar: number) => (from >= 2 ? { start: Math.max(0, from - 3), count: 0 } : { start: 0, count: bar })

/** Peak heights (0 to 1) of a track across the whole project. */
export function picture(x: Float32Array, start: number, rate: number, total: number, bars = 72): number[] {
  const size = (total * rate) / bars, from = start * rate
  const v = Array.from({ length: bars }, (_, i) => { let m = 0; const a = Math.max(0, Math.floor(i * size - from)), b = Math.min(x.length, Math.floor((i + 1) * size - from)); for (let k = a; k < b; k += 4) m = Math.max(m, Math.abs(x[k])); return m })
  const top = Math.max(...v, 0.02)
  return v.map(a => a / top)
}

export const stamp = (s: number) => { const t = Math.max(0, s); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t * 100) % 100)).padStart(2, '0')}` }
