/** Chords that belong to a key, and playable shapes for them on any tuning. */
import { spell } from './harmony'

export interface KeyChord { numeral: string; root: number; notes: number[]; suffix: string }
const Q = { maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], m7b5: [0, 3, 6, 10] }
const MAJOR: [number, string, keyof typeof Q][] = [[0, 'I', 'maj7'], [2, 'ii', 'm7'], [4, 'iii', 'm7'], [5, 'IV', 'maj7'], [7, 'V7', '7'], [9, 'vi', 'm7'], [11, 'vii', 'm7b5']]
const MINOR: [number, string, keyof typeof Q][] = [[0, 'i', 'm7'], [2, 'ii', 'm7b5'], [3, 'III', 'maj7'], [5, 'iv', 'm7'], [7, 'v', 'm7'], [8, 'VI', 'maj7'], [10, 'VII7', '7']]

export const isMinor = (scale: number[]) => scale.includes(3) && !scale.includes(4)
export function keyChords(root: number, minor: boolean): KeyChord[] {
  return (minor ? MINOR : MAJOR).map(([n, numeral, q]) => ({ numeral, root: (root + n) % 12, notes: Q[q], suffix: q }))
}
export const chordLabel = (c: KeyChord, root: number, minor: boolean) => spell(c.root, { root, minor }) + c.suffix

export const VOICINGS = [{ id: 'root', name: 'Root' }, { id: 'first', name: '1st Inversion' }, { id: 'drop2', name: 'Drop 2' }, { id: 'barred', name: 'Barred' }] as const
export type VoicingId = (typeof VOICINGS)[number]['id']

/** Semitones above the chord root, lowest note first. */
export function shapeOf(notes: number[], v: VoicingId): number[] {
  const [, third, fifth, seventh] = notes
  if (v === 'first') return [third, fifth, seventh, 12]
  if (v === 'drop2') return [fifth - 12, 0, third, seventh]
  if (v === 'barred') return [0, fifth, 12, 12 + third]
  return [0, third, fifth, seventh]
}

/** One note per string, within reach of the hand; drops the fifth if all four cannot be reached. Gives [string, fret] pairs. */
export function findShape(root: number, notes: number[], v: VoicingId, tuning: number[], frets = 15): [number, number][] {
  const full = shapeOf(notes, v), fifth = notes[2]
  for (const shape of [full, full.filter(n => (n + 12) % 12 !== fifth % 12)]) {
    let best: [number, number][] = [], cost = Infinity
    for (let base = tuning[0] - 12; base <= tuning[tuning.length - 1] + frets; base++) {
      if (((base % 12) + 12) % 12 !== root) continue
      const walk = (i: number, s: number, got: [number, number][]) => {
        if (i === shape.length) {
          const f = got.map(g => g[1]).filter(x => x > 0), low = f.length ? Math.min(...f) : 0, span = f.length ? Math.max(...f) - low : 0
          const c = span * 3 + low + (got[got.length - 1][0] - got[0][0] - got.length + 1) * 2
          if (span <= 4 && c < cost) { cost = c; best = [...got] }
          return
        }
        for (let k = s; k < tuning.length; k++) { const f = base + shape[i] - tuning[k]; if (f >= 0 && f <= frets) walk(i + 1, k + 1, [...got, [k, f]]) }
      }
      walk(0, 0, [])
    }
    if (best.length) return best
  }
  return []
}

/** Finger for each note, one finger per fret from the lowest; 0 is an open string. */
export function fingers(shape: [number, number][]) {
  const f = shape.map(s => s[1]).filter(x => x > 0), low = f.length ? Math.min(...f) : 0
  return shape.map(s => (s[1] === 0 ? 0 : Math.min(4, s[1] - low + 1)))
}
