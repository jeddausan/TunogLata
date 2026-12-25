export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

export const noteName = (midi: number) => NOTE_NAMES[((midi % 12) + 12) % 12]
export const octave = (midi: number) => Math.floor(midi / 12) - 1
export const midiToFreq = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12)
export const freqToMidi = (freq: number, a4 = 440) => 69 + 12 * Math.log2(freq / a4)

export interface Tuning { id: string; name: string; group: string; notes: number[]; custom?: boolean }

const down = (notes: number[], n = 1) => notes.map(x => x - n)
const BASS4 = [28, 33, 38, 43]
const BASS5 = [23, ...BASS4]
const BASS6 = [...BASS5, 48]
const GUITAR = [40, 45, 50, 55, 59, 64]

/** Lowest string first, as MIDI note numbers. */
export const TUNINGS: Tuning[] = [
  { id: 'bass4', group: '4-string bass', name: 'Standard', notes: BASS4 },
  { id: 'bass4-dropd', group: '4-string bass', name: 'Drop D', notes: [26, 33, 38, 43] },
  { id: 'bass4-half', group: '4-string bass', name: 'Half step down', notes: down(BASS4) },
  { id: 'bass4-whole', group: '4-string bass', name: 'Whole step down', notes: down(BASS4, 2) },
  { id: 'bass4-bead', group: '4-string bass', name: 'BEAD', notes: [23, 28, 33, 38] },
  { id: 'bass5', group: '5-string bass', name: 'Standard', notes: BASS5 },
  { id: 'bass5-highc', group: '5-string bass', name: 'High C', notes: [...BASS4, 48] },
  { id: 'bass5-half', group: '5-string bass', name: 'Half step down', notes: down(BASS5) },
  { id: 'bass6', group: '6-string bass', name: 'Standard', notes: BASS6 },
  { id: 'bass6-half', group: '6-string bass', name: 'Half step down', notes: down(BASS6) },
  { id: 'guitar', group: 'Guitar', name: 'Standard', notes: GUITAR },
  { id: 'guitar-dropd', group: 'Guitar', name: 'Drop D', notes: [38, ...GUITAR.slice(1)] },
  { id: 'guitar-half', group: 'Guitar', name: 'Half step down', notes: down(GUITAR) },
  { id: 'ukulele', group: 'Ukulele', name: 'Standard', notes: [67, 60, 64, 69] },
]

export interface Reading { target: number; cents: number; stringIndex: number | null }

/**
 * Compare a pitch with the tuning. With a locked string the target is that string, and a reading
 * one octave out is folded back, since phone mics often hear a low string's overtone.
 */
export function readPitch(freq: number, a4: number, notes: number[], locked: number | null): Reading {
  const midi = freqToMidi(freq, a4)
  if (locked !== null) {
    const target = notes[locked]
    let diff = midi - target
    if (Math.abs(diff - 12) < 1) diff -= 12
    else if (Math.abs(diff + 12) < 1) diff += 12
    return { target, cents: diff * 100, stringIndex: locked }
  }
  let best = 0
  notes.forEach((n, i) => { if (Math.abs(midi - n) < Math.abs(midi - notes[best])) best = i })
  if (Math.abs(midi - notes[best]) <= 2.5) return { target: notes[best], cents: (midi - notes[best]) * 100, stringIndex: best }
  const nearest = Math.round(midi)
  return { target: nearest, cents: (midi - nearest) * 100, stringIndex: null }
}

/** Within this many cents, a string is in tune. */
export const IN_TUNE = 4
/** The string that has reached its note. It stays that one while the pitch wobbles, so it is only announced once. */
export const landed = (was: number | null, string: number | null, cents: number) =>
  Math.abs(cents) <= IN_TUNE || (was === string && Math.abs(cents) <= 10) ? string : null
