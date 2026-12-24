import type { TabNote } from './theory'

export interface Exercise { id: string; name: string; goal: string; bpm: number; notes: TabNote[] }

const n = (s: string): TabNote[] => s.trim().split(/\s+/).map(w => (w === '.' ? null : [('EADG').indexOf(w[0]), Number(w.slice(1))] as [number, number]))

/** Eighth notes for a standard 4-string bass. */
export const EXERCISES: Exercise[] = [
  { id: 'spider', name: 'Four-finger walk', goal: 'One finger per fret. Keep fingers close to the neck and every note the same length.', bpm: 60, notes: n('E5 E6 E7 E8 A5 A6 A7 A8 D5 D6 D7 D8 G5 G6 G7 G8 G8 G7 G6 G5 D8 D7 D6 D5 A8 A7 A6 A5 E8 E7 E6 E5') },
  { id: 'cross', name: 'String crossing', goal: 'Alternate your plucking fingers strictly, even when you change strings.', bpm: 70, notes: n('E5 A5 E5 A5 A5 D5 A5 D5 D5 G5 D5 G5 D5 A5 E5 A5') },
  { id: 'major', name: 'G major scale', goal: 'Up and down in one position. Say the note names as you play.', bpm: 80, notes: n('E3 E5 A2 A3 A5 D2 D4 D5 D5 D4 D2 A5 A3 A2 E5 E3') },
  { id: 'minpent', name: 'A minor pentatonic', goal: 'Two notes per string. Learn this shape and you can move it to any key.', bpm: 80, notes: n('E5 E8 A5 A7 D5 D7 G5 G7 G7 G5 D7 D5 A7 A5 E8 E5') },
  { id: 'rfo', name: 'Root, fifth, octave', goal: 'The most useful shape in bass. Mute the strings you are not playing.', bpm: 90, notes: n('E3 A5 D5 A5 E3 A5 D5 A5 E8 A10 D10 A10 E5 A7 D7 A7') },
  { id: 'triads', name: 'Triads through G major', goal: 'Hear the change between major and minor chords.', bpm: 70, notes: n('E3 A2 A5 A2 E5 A3 A7 A3 E7 A5 A9 A5 E8 A7 A10 A7') },
  { id: 'octaves', name: 'Octave bounce', goal: 'Thumb the low note and pop the high one, or pluck both. Keep it even.', bpm: 85, notes: n('E3 D5 E3 D5 E5 D7 E5 D7 E8 D10 E8 D10 E5 D7 E3 D5') },
  { id: 'chromatic', name: 'Chromatic approach', goal: 'Land on each chord note from one fret below.', bpm: 75, notes: n('E2 E3 A1 A2 A4 A5 D4 D5 D4 D5 A4 A5 A1 A2 E2 E3') },
  { id: 'walkblues', name: 'Walking over G7 to C7', goal: 'Play long, connected notes that lead into the next chord.', bpm: 100, notes: n('E3 . A2 . A5 . D2 . D3 . D2 . A5 . A2 . A3 . D2 . D5 . G2 . G3 . D5 . D2 . A2 .') },
  { id: 'rests', name: 'Rests that groove', goal: 'Stop each note cleanly. The silence is part of the line.', bpm: 88, notes: n('A3 . . A3 . A3 A5 . A3 . . A3 D5 . D3 .') },
]

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Days in a row with practice, counting back from today, or from yesterday if today is still empty. */
export function streak(log: Record<string, number>, today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (!(log[dayKey(d)] > 0)) d.setDate(d.getDate() - 1)
  let n = 0
  while (log[dayKey(d)] > 0) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export const EAR_LEVELS = [
  { id: 'easy', name: 'Easy', intervals: [4, 7, 12] },
  { id: 'medium', name: 'Medium', intervals: [2, 3, 4, 5, 7, 12] },
  { id: 'hard', name: 'Hard', intervals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
]
export const INTERVAL_NAMES = ['Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave']
