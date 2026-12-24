import { describe, expect, it } from 'vitest'
import { isChordLine, parseChord, parseProgression, tab, transposeSheet } from '../src/lib/theory'
import { STYLES, fitToChord, stepTime, bassRoot } from '../src/lib/styles'
import { EXERCISES, streak } from '../src/lib/practice'
import { pitchShift } from '../src/lib/shift'
import { detectPitch } from '../src/lib/pitch'

describe('chords', () => {
  it('reads chords', () => {
    expect(parseChord('Bbm7')).toMatchObject({ root: 10, notes: [10, 1, 5, 8] })
    expect(parseChord('D/F#')).toMatchObject({ root: 2, bass: 6 })
    expect(parseChord('Hm')).toBeNull(); expect(parseChord('Cfoo')).toBeNull()
  })
  it('reads progressions', () => {
    const p = parseProgression('| Am | F G | % | Zz |')
    expect(p.bars.map(b => b.map(c => c.name))).toEqual([['Am'], ['F', 'G'], ['F', 'G']]); expect(p.bad).toEqual(['Zz'])
    expect(parseProgression('C G Am F').bars).toHaveLength(4)
  })
  it('knows chord lines from words and tabs', () => {
    expect(isChordLine('Am   F#m7  C/G')).toBe(true); expect(isChordLine('A dog Came')).toBe(false); expect(isChordLine('G|--5--7--|')).toBe(false)
  })
  it('transposes and keeps chords over their words', () => {
    expect(transposeSheet('[Am]one [F]two', 2)).toBe('[Bm]one [G]two')
    const out = transposeSheet('E     A     B\nplain words stay', 1).split('\n')
    expect(out).toEqual(['F     Bb    C', 'plain words stay'])
    expect(transposeSheet('G|--5--7--|', 3)).toBe('G|--5--7--|')
    expect(transposeSheet(transposeSheet('C  G/B  Am', 5), -5)).toBe('C  G/B  Am')
  })
})
describe('styles', () => {
  it('fits the pattern to the chord', () => {
    expect(fitToChord(4, parseChord('Am')!)).toBe(3); expect(fitToChord(7, parseChord('Bdim')!)).toBe(6); expect(fitToChord(10, parseChord('Cmaj7')!)).toBe(11)
  })
  it('swings and stays in range', () => {
    expect(stepTime(2, 60, 8)).toBeCloseTo(2 / 3); expect(stepTime(4, 60, 8)).toBeCloseTo(1); expect(bassRoot(4)).toBe(28); expect(bassRoot(3)).toBe(39)
    for (const s of STYLES) expect(s.groove.bass.every(b => b === null || (b >= 0 && b <= 12))).toBe(true)
  })
})
describe('practice', () => {
  it('exercises are playable and tabs line up', () => {
    for (const e of EXERCISES) {
      expect(e.notes.length % 8, e.id).toBe(0)
      expect(e.notes.every(n => !n || (n[0] >= 0 && n[1] >= 0 && n[1] <= 20)), e.id).toBe(true)
      expect(new Set(tab(e.notes).split('\n').map(l => l.length)).size, e.id).toBe(1)
    }
  })
  it('counts a streak', () => {
    const t = new Date(2027, 0, 2)
    expect(streak({ '2027-01-01': 5, '2026-12-31': 3, '2026-12-29': 9 }, t)).toBe(2); expect(streak({}, t)).toBe(0)
  })
})
describe('key change', () => {
  for (const st of [-5, -1, 2, 6]) it(`moves pitch by ${st} and keeps the length`, async () => {
    const rate = 44100, x = Float32Array.from({ length: rate * 2 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 110 * i) / rate) + 0.1 * Math.sin((2 * Math.PI * 220 * i) / rate))
    const [y] = (await pitchShift([x], rate, st))!
    expect(y.length).toBe(x.length)
    const f = detectPitch(y.subarray(40000, 48192), rate)!.freq
    expect(Math.abs(1200 * Math.log2(f / (110 * 2 ** (st / 12))))).toBeLessThan(8)
  })
})
