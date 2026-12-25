export const SCALES: { id: string; name: string; notes: number[] }[] = [
  { id: 'major', name: 'Major', notes: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', name: 'Natural minor', notes: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'minpent', name: 'Minor pentatonic', notes: [0, 3, 5, 7, 10] },
  { id: 'majpent', name: 'Major pentatonic', notes: [0, 2, 4, 7, 9] },
  { id: 'blues', name: 'Blues', notes: [0, 3, 5, 6, 7, 10] },
  { id: 'dorian', name: 'Dorian', notes: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'phrygian', name: 'Phrygian', notes: [0, 1, 3, 5, 7, 8, 10] },
  { id: 'lydian', name: 'Lydian', notes: [0, 2, 4, 6, 7, 9, 11] },
  { id: 'mixo', name: 'Mixolydian', notes: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'locrian', name: 'Locrian', notes: [0, 1, 3, 5, 6, 8, 10] },
  { id: 'harmmin', name: 'Harmonic minor', notes: [0, 2, 3, 5, 7, 8, 11] },
  { id: 'melmin', name: 'Melodic minor', notes: [0, 2, 3, 5, 7, 9, 11] },
  { id: 'chromatic', name: 'Chromatic', notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
]
export const ARPEGGIOS: { id: string; name: string; notes: number[] }[] = [
  { id: 'a-maj', name: 'Major', notes: [0, 4, 7] },
  { id: 'a-min', name: 'Minor', notes: [0, 3, 7] },
  { id: 'a-7', name: 'Dominant 7', notes: [0, 4, 7, 10] },
  { id: 'a-maj7', name: 'Major 7', notes: [0, 4, 7, 11] },
  { id: 'a-m7', name: 'Minor 7', notes: [0, 3, 7, 10] },
  { id: 'a-m7b5', name: 'Half-diminished', notes: [0, 3, 6, 10] },
  { id: 'a-dim', name: 'Diminished', notes: [0, 3, 6] },
  { id: 'a-aug', name: 'Augmented', notes: [0, 4, 8] },
  { id: 'a-sus4', name: 'Sus 4', notes: [0, 5, 7] },
]
export const DEGREES = ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']

export interface Chord { name: string; root: number; notes: number[]; bass: number }

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const pcOf = (s: string) => (LETTER[s[0]] + (/[#♯]/.test(s) ? 1 : 0) - (/[b♭]/.test(s.slice(1)) ? 1 : 0) + 12) % 12

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7], maj: [0, 4, 7], M: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], '-': [0, 3, 7], '5': [0, 7],
  '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], '-7': [0, 3, 7, 10],
  '9': [0, 4, 7, 10, 2], maj9: [0, 4, 7, 11, 2], m9: [0, 3, 7, 10, 2], add9: [0, 4, 7, 2], '11': [0, 4, 7, 10, 5], m11: [0, 3, 7, 10, 5], '13': [0, 4, 7, 10, 9],
  sus: [0, 5, 7], sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6], '°': [0, 3, 6], dim7: [0, 3, 6, 9], '°7': [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10], 'ø': [0, 3, 6, 10], aug: [0, 4, 8], '+': [0, 4, 8], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3], mmaj7: [0, 3, 7, 11],
}

export function parseChord(text: string): Chord | null {
  const m = /^([A-G][#b♯♭]?)([^/]*)(?:\/([A-G][#b♯♭]?))?$/.exec(text.trim())
  if (!m) return null
  const q = QUALITIES[m[2].replace('♭', 'b').replace('♯', '#')]
  if (!q) return null
  const root = pcOf(m[1])
  return { name: text.trim(), root, notes: q.map(n => (root + n) % 12), bass: m[3] ? pcOf(m[3]) : root }
}

/** One entry per bar; each bar holds 1, 2 or 4 chords. "%" repeats the bar before. */
export function parseProgression(text: string): { bars: Chord[][]; bad: string[] } {
  const bars: Chord[][] = [], bad: string[] = []
  const hasBars = text.includes('|')
  const cells = hasBars ? text.split(/[|\n]/) : text.split(/[\s,]+/)
  for (const cell of cells) {
    const words = cell.trim().split(/[\s,]+/).filter(Boolean)
    if (!words.length) continue
    if (words.length === 1 && words[0] === '%') { if (bars.length) bars.push(bars[bars.length - 1]); continue }
    const chords: Chord[] = []
    for (const w of words) { const c = parseChord(w); if (c) chords.push(c); else bad.push(w) }
    if (chords.length === 3) chords.splice(1, 0, chords[0])
    if (chords.length > 4) { bad.push(`${words.join(' ')} (four chords a bar at most)`); continue }
    if (chords.length) bars.push(chords)
  }
  return { bars, bad }
}

const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function transposeChord(chord: string, by: number, flats: boolean) {
  return chord.replace(/(^|\/)([A-G])([#b♯♭]?)/g, (_, pre, l, acc) => pre + (flats ? FLAT : SHARP)[(((pcOf(l + acc) + by) % 12) + 12) % 12])
}

const CHORD_WORD = /^\(?[A-G][#b♯♭]?(maj|min|dim|aug|sus|add|m|M|°|ø|\+|-|\d|[#b♯♭]\d)*(\/[A-G][#b♯♭]?)?\)?$/
export function isChordLine(line: string) {
  const w = line.trim().split(/\s+/).filter(Boolean)
  return w.some(x => CHORD_WORD.test(x)) && w.every(x => CHORD_WORD.test(x) || /^(\||\|\||%|-|x\d+|\/|N\.?C\.?)$/.test(x))
}
export const isTabLine = (line: string) => /^\s*[A-Ga-g][#b♯♭]?\s?\|[-\d|hpbrsx/\\~^().\s]+$/.test(line) || /^\s*[A-Ga-g]?[#b]?\s*\|?[-\d|hpbrsx/\\~^().\s]*-{2,}/.test(line)

/** Transposes chords in [brackets] and on chord-only lines, keeping chords lined up over the words. */
export function transposeSheet(text: string, by: number): string {
  if (by % 12 === 0) return text
  // Use flats when the result lands on more flat-friendly roots.
  const roots = [...text.matchAll(/\[([A-G][#b♯♭]?)/g)].map(m => m[1])
  for (const l of text.split('\n')) if (isChordLine(l)) for (const m of l.matchAll(/(?:^|\s)([A-G][#b♯♭]?)/g)) roots.push(m[1])
  const moved = roots.map(r => (((pcOf(r) + by) % 12) + 12) % 12)
  const flats = moved.filter(p => [3, 5, 8, 10].includes(p)).length >= moved.filter(p => [1, 4, 6, 9, 11].includes(p)).length
  return text.split('\n').map(line => {
    if (isChordLine(line)) {
      let debt = 0
      return line.replace(/(\S+)(\s*)/g, (_, w: string, gap: string) => {
        const t = CHORD_WORD.test(w) ? (w[0] === '(' ? '(' + transposeChord(w.slice(1), by, flats) : transposeChord(w, by, flats)) : w
        debt += t.length - w.length
        const space = gap ? Math.max(1, gap.length - debt) : 0
        debt -= gap.length - space
        return t + ' '.repeat(space)
      })
    }
    return line.replace(/\[([^\]]+)\]/g, (all, c: string) => (CHORD_WORD.test(c.trim()) ? `[${transposeChord(c.trim(), by, flats)}]` : all))
  }).join('\n')
}

/** Tab, by default for a 4-string bass from [string, fret] pairs; string 0 is the low E, null is a rest. */
export type TabNote = [number, number] | null
export function tab(notes: TabNote[], perBar = 8, names = ['E', 'A', 'D', 'G']): string {
  const wide = Math.max(...names.map(n => n.length))
  return names.map((_, s) => s).reverse().map(s => names[s].padEnd(wide) + '|' + notes.map((n, i) => {
    const wide = notes[i] && notes[i]![1] > 9 ? 3 : 2
    const cell = (n && n[0] === s ? String(n[1]) : '').padEnd(wide, '-')
    return cell + ((i + 1) % perBar === 0 ? '|' : '')
  }).join('')).join('\n')
}

/** The chord at a step of a bar with 16 steps. */
export const chordAt = (bar: Chord[], step: number) => bar[Math.floor((step * bar.length) / 16)]
/** The chord after the one playing now, and how many steps away it is. */
export function coming(bars: Chord[][], at: number, step: number) {
  const now = chordAt(bars[at], step)
  for (let s = step; s < 16; s++) if (chordAt(bars[at], s) !== now) return { chord: chordAt(bars[at], s), steps: s - step }
  return { chord: bars[(at + 1) % bars.length][0], steps: 16 - step }
}
