/** Drum and bass styles. Steps are sixteenth notes; bass notes are semitones above the chord root. */
export type Row = 'kick' | 'snare' | 'hat' | 'open' | 'clap'
export const ROWS: { id: Row; name: string }[] = [
  { id: 'kick', name: 'Kick' }, { id: 'snare', name: 'Snare' }, { id: 'hat', name: 'Hi-hat' }, { id: 'open', name: 'Open hat' }, { id: 'clap', name: 'Perc / Clap' },
]
export interface Groove { drums: Record<Row, boolean[]>; bass: (number | null)[]; swing: 0 | 8 | 16; slap: boolean; steps: 16 | 32; /** How much swing, 0 to 1. */ amount: number }
export interface Style { id: string; name: string; bpm: number; groove: Groove; keys: number[] }

const row = (s: string) => Array.from({ length: 16 }, (_, i) => s[i] === 'x')
const line = (s: string): (number | null)[] => {
  const w = s.trim().split(/\s+/)
  return Array.from({ length: 16 }, (_, i) => (!w[i] || w[i] === '.' ? null : Number(w[i])))
}
const g = (kick: string, snare: string, hat: string, open: string, clap: string, bass: string, swing: 0 | 8 | 16 = 0, slap = false): Groove =>
  ({ drums: { kick: row(kick), snare: row(snare), hat: row(hat), open: row(open), clap: row(clap) }, bass: line(bass), swing, slap, steps: 16, amount: swing ? 1 : 0 })

export const STYLES: Style[] = [
  { id: 'rock', name: 'Rock', bpm: 110, keys: [0], groove: g('x-----x-x-------', '----x-------x---', 'x-x-x-x-x-x-x-x-', '', '', '0 . 0 . 0 . 0 . 0 . 0 . 0 . 0 .') },
  { id: 'pop', name: 'Pop', bpm: 100, keys: [0, 8], groove: g('x-----x---x-----', '----x-------x---', 'x-x-x-x-x-x-x-x-', '', '----x-------x---', '0 . . 0 . . 0 . 0 . . 0 . . 7 .') },
  { id: 'funk', name: 'Funk', bpm: 96, keys: [2, 7, 10], groove: g('x--x--x---x--x--', '----x--x-x--x---', 'xxxxxxxxxxxxxx-x', '--------------x-', '', '0 . . 0 . . 12 . . . 0 . 10 . 12 .') },
  { id: 'slap', name: 'Slap', bpm: 100, keys: [4, 12], groove: g('x--x----x-x-----', '----x-------x---', 'x-xxx-xxx-xxx-xx', '', '', '0 . 12 . . 0 12 . 0 . 12 . 10 . 12 .', 0, true) },
  { id: 'reggae', name: 'Reggae', bpm: 76, keys: [4, 12], groove: g('--------x-------', '--------x-------', 'x-x-x-x-x-x-x-x-', '', '', '. . . . 0 . 0 . 4 . . . 7 . 4 .', 8) },
  { id: 'gospel', name: 'Gospel', bpm: 84, keys: [0, 6, 10], groove: g('x------x--x-----', '----x-------x--x', 'x-x-x-x-x-x-x-x-', '', '----x-------x---', '0 . . . . . 0 2 4 . . 7 . . 9 .', 16) },
  { id: 'disco', name: 'Disco', bpm: 118, keys: [2, 6, 10, 14], groove: g('x---x---x---x---', '----x-------x---', 'x---x---x---x---', '--x---x---x---x-', '', '0 . 12 . 0 . 12 . 0 . 12 . 0 . 12 .') },
  { id: 'walking', name: 'Walking swing', bpm: 120, keys: [0, 6], groove: g('x-------x-------', '', 'x---x-x-x---x-x-', '', '----x-------x---', '0 . . . 4 . . . 7 . . . 9 . . .', 8) },
  { id: 'bossa', name: 'Bossa', bpm: 124, keys: [0, 6, 12], groove: g('x-----x-x-----x-', '', 'xxxxxxxxxxxxxxxx', '', 'x--x--x---x--x--', '0 . . . . . 7 . 7 . . . . . 0 .') },
  { id: 'ballad', name: 'Ballad', bpm: 68, keys: [0], groove: g('x-------x-x-----', '----x-------x---', 'x-x-x-x-x-x-x-x-', '', '', '0 . . . . . . . 7 . . . . . 12 .') },
]
export const emptyGroove = (): Groove => g('', '', '', '', '', '')

/** Seconds a step starts after the bar line, with swing delaying the off-beats. */
export function stepTime(step: number, bpm: number, swing: 0 | 8 | 16, amount = 1) {
  const s = 15 / bpm
  let t = step * s
  if (swing === 8 && step % 4 === 2) t += (2 / 3) * s * amount
  if (swing === 8 && step % 4 === 3) t += (1 / 3) * s * amount
  if (swing === 16 && step % 2 === 1) t += (s / 3) * amount
  return t
}

/** Lowest E1-to-D♯2 placing of a pitch class, so lines sit where a bass plays them. */
export const bassRoot = (pc: number) => 28 + ((pc - 4 + 12) % 12)

/** Moves a pattern note onto the chord: a pattern's third follows the chord's own third, and so on. */
export function fitToChord(interval: number, chord: { root: number; notes: number[] }) {
  const has = (n: number) => chord.notes.includes((chord.root + n) % 12)
  const oct = Math.floor(interval / 12) * 12
  const n = interval - oct
  if (n === 4) return oct + (has(4) ? 4 : has(3) ? 3 : has(5) ? 5 : 7)
  if (n === 7) return oct + (has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7)
  if (n === 10) return oct + (has(11) ? 11 : has(9) && !has(10) ? 9 : 10)
  if (n === 9) return oct + (has(3) && has(10) ? 10 : 9)
  return interval
}
