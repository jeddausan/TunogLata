/** The "1, 2, 3, 4" before a band recording. Times are in seconds from the first beat of the take. */
import type { Level, MetroConfig } from './rhythm'

/** What the leader chose: nothing, a count-in, or a count-in and a click all through. */
export type BandCount = 'off' | 'in' | 'all'
/** Sent to every device. `shown` means the metronome already clicks, so the count is only shown. */
export interface Count { metro: MetroConfig; click: 'in' | 'all' | 'shown' }

/** Recording begins this long before the first beat, so a note played slightly early keeps its start. */
export const EARLY = 0.1

const beatOf = (m: MetroConfig) => 60 / m.bpm
export const barOf = (m: MetroConfig) => m.beats.length * beatOf(m)

/** The clicks from `from` up to `to`. With `click` they go on through the take. */
export function countBeats(m: MetroConfig, from: number, to: number, click: boolean): { time: number; level: Level }[] {
  const beat = beatOf(m), bar = m.beats.length, out: { time: number; level: Level }[] = []
  for (let n = Math.max(-bar, Math.ceil(from / beat - 1e-9) + 0); n < to / beat - 1e-9 && (click || n < 0); n++) {
    const level = m.beats[(n + bar) % bar]
    out.push({ time: n * beat, level: n < 0 ? level || 1 : level })
  }
  return out
}

/** The number to show, or null when not counting in. */
export function shownBeat(m: MetroConfig, t: number): number | null {
  const n = Math.floor(t / beatOf(m) + 1e-9) + m.beats.length + 1
  return t < 0 && n >= 1 ? n : null
}

/** When the first beat of the take falls, on the clock `now` is on. A metronome that is playing keeps its bars. */
export function takeStart(playing: { next: number; beat: number } | null, now: number, m: MetroConfig): number {
  const bar = barOf(m), soonest = now + Math.max(1.5, bar + 0.7)
  if (!playing) return soonest
  const first = playing.next + ((m.beats.length - (playing.beat % m.beats.length)) % m.beats.length) * beatOf(m)
  return first + Math.max(1, Math.ceil((now + Math.max(1.5, bar) - first) / bar - 1e-9)) * bar
}
