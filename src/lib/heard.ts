/** Turns what the live listener heard into a page for the songbook. */
import { findBeats, gridBpm } from './beats'
import { chordName, keyName, type Key } from './harmony'

export interface Heard { chord: number; secs: number }

const plain = (s: string) => s.replace(/♭/g, 'b').replace(/♯/g, '#')

/** Four chords to a line. Chords that held for less than 0.6 seconds are left out as slips. */
export function heardSheet(list: Heard[], key: Key | null): string {
  const names: string[] = []
  let last = -1
  for (const h of list) if (h.chord >= 0 && h.secs >= 0.6 && h.chord !== last) { names.push(plain(chordName(last = h.chord, key))) }
  const lines: string[] = []
  for (let i = 0; i < names.length; i += 4) lines.push(names.slice(i, i + 4).map(n => n.padEnd(4)).join('').trimEnd())
  return lines.join('\n')
}
/** The key as the songbook reads it, so it moves along when the song is transposed. */
export const heardKey = (k: Key | null) => (k ? plain(keyName(k)) : '')

/** Beats per minute, or 0 when there is too little sound or no clear beat. */
export function heardTempo(x: Float32Array, rate: number): number {
  if (x.length < rate * 12) return 0
  // Half the rate is plenty for finding beats.
  const half = Float32Array.from({ length: x.length >> 1 }, (_, i) => (x[2 * i] + x[2 * i + 1]) / 2)
  if (!half.some(v => Math.abs(v) > 0.003)) return 0
  const g = findBeats(half, rate / 2)
  return g.sure ? gridBpm(g) : 0
}
