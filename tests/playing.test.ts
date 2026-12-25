import { describe, expect, it } from 'vitest'
import { TEST_CLICKS, findNotes, judge, measureDelay, percent, placeOnNeck, toGrid } from '../src/lib/notes'
import { findTempo, toBars } from '../src/lib/arrange'
import { isTabLine, parseProgression, tab } from '../src/lib/theory'
import { EXERCISES } from '../src/lib/practice'
import { DEFAULTS, clean } from '../src/lib/store'

let seed = 5
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
const R = 48000

/** A plucked line: each note damps the one before, over room noise and an optional hi-hat click. */
function play(notes: { m: number; t: number; len: number }[], { secs = 0, noise = 0.0015, hat = 0, thin = false } = {}) {
  const x = new Float32Array(Math.ceil((secs || Math.max(...notes.map(n => n.t + n.len)) + 0.5) * R))
  for (const n of notes) {
    const f = 440 * 2 ** ((n.m - 69) / 12), a = Math.round(n.t * R), len = Math.round((n.len + 0.03) * R)
    const amps = thin ? [0.12, 0.6, 1, 0.6, 0.4, 0.3] : [1, 0.7, 0.45, 0.3, 0.2, 0.12]
    const ph = amps.map(() => rnd() * 3)
    for (let i = 0; i < len && a + i < x.length; i++) {
      const t = i / R, off = t > n.len ? Math.exp(-(t - n.len) / 0.008) : 1, on = Math.min(1, t / 0.004)
      let s = 0
      amps.forEach((v, h) => { s += v * Math.exp(-t * (1 + h * 0.9)) * Math.sin(2 * Math.PI * f * (h + 1) * t + ph[h]) })
      x[a + i] += 0.12 * s * on * off
    }
  }
  for (let i = 0; i < x.length; i++) x[i] += noise * rnd()
  if (hat) for (let t = 0; t < x.length / R; t += hat) { let p = 0; for (let i = 0; i < 0.05 * R; i++) { const w = rnd(), j = Math.round(t * R) + i; if (j < x.length) x[j] += 0.05 * (w - p) * Math.exp(-i / (0.012 * R)); p = w } }
  return x
}
const line = (midis: (number | null)[], step: number, start = 0.3, hold = 0.95) => midis.flatMap((m, i) => (m === null ? [] : [{ m, t: start + i * step, len: step * hold }]))

describe('hearing a bass line', () => {
  const cases: [string, (number | null)[], number, object][] = [
    ['scale in eighths at 90', [31, 33, 35, 36, 38, 40, 42, 43], 1 / 3, {}],
    ['repeated notes', [28, 28, 28, 28, 33, 33, 33, 33], 0.3, {}],
    ['eighths at 140', [33, 36, 38, 40, 43, 40, 38, 36], 60 / 280, {}],
    ['low B string', [23, 23, 26, 28, 23, 30, 28, 26], 0.35, {}],
    ['thin phone mic with hi-hat', [28, 31, 33, 28, 35, 33, 31, 28], 0.33, { thin: true, hat: 0.33 }],
    ['with rests', [33, null, null, 33, null, 33, 35, null, 33], 0.3, {}],
  ]
  for (const [name, m, step, opt] of cases) it(name, () => {
    const want = line(m, step), got = findNotes(play(want, opt), R)
    expect(got.map(n => n.midi)).toEqual(want.map(n => n.m))
    got.forEach((g, i) => expect(Math.abs(g.start - want[i].t), `note ${i}`).toBeLessThan(0.03))
  })
  // One test each: together they take seconds, close to the time limit on a slow computer.
  for (const e of EXERCISES) it(`hears the exercise ${e.name} at its starting tempo`, () => {
    const want = line(e.notes.map(n => (n ? 28 + n[0] * 5 + n[1] : null)), 30 / e.bpm)
    expect(findNotes(play(want, { hat: 60 / e.bpm }), R).map(n => n.midi)).toEqual(want.map(n => n.m))
  })
  it('silence, noise and clicks alone give no notes', () => {
    expect(findNotes(new Float32Array(R), R)).toEqual([])
    expect(findNotes(play([], { secs: 3, noise: 0.01 }), R)).toEqual([])
    expect(findNotes(play([], { secs: 3, hat: 0.4 }), R)).toEqual([])
  })
})

describe('tab', () => {
  const bass = [28, 33, 38, 43]
  it('chooses playable positions', () => {
    expect(placeOnNeck([28, 33, 38, 43], bass)).toEqual([[0, 0], [1, 0], [2, 0], [3, 0]])
    const scale = placeOnNeck([31, 33, 35, 36, 38, 40, 42, 43], bass)
    expect(scale.every(p => p && p[1] <= 5)).toBe(true)
    // A high line stays in one place instead of jumping along the neck.
    const high = placeOnNeck([48, 50, 51, 53, 55, 53, 51, 50], bass).map(p => p![1])
    expect(Math.max(...high) - Math.min(...high)).toBeLessThanOrEqual(5)
    expect(placeOnNeck([20, 31], bass)[0]).toBeNull()
    for (const [i, p] of placeOnNeck([23, 30, 41, 52], [23, ...bass]).entries()) expect([23, ...bass][p![0]] + p![1]).toBe([23, 30, 41, 52][i])
  })
  it('lines notes up with the beat', () => {
    const g = toGrid([{ midi: 28, start: 1.02, end: 1.2 }, { midi: 31, start: 1.74, end: 1.9 }, { midi: 33, start: 2.01, end: 2.4 }], 120, 8, 1)
    expect(g).toHaveLength(8); expect(g.map(n => n?.midi ?? 0)).toEqual([28, 0, 0, 31, 33, 0, 0, 0])
  })
  it('draws any tuning and the songbook knows it as tab', () => {
    const t = tab([[0, 3], [4, 10], null, [2, 5]], 4, ['B♭', 'E♭', 'A♭', 'D♭', 'G♭'])
    expect(new Set(t.split('\n').map(l => l.length)).size).toBe(1)
    const full = tab([[0, 3], [0, 5], [0, 3], [0, 5]], 4)
    for (const l of [...t.split('\n'), ...full.split('\n')]) expect(isTabLine(l), l).toBe(true)
    expect(isTabLine('Am | F | C')).toBe(false)
  })
})

describe('scoring', () => {
  const want = [31, 33, 35, 36].map((midi, i) => ({ midi, time: 10 + i * 0.5 }))
  const at = (d: number[], m = [31, 33, 35, 36]) => d.map((x, i) => ({ midi: m[i], start: 10 + i * 0.5 + x + 0.12, end: 11 }))
  it('sorts right, early, late, wrong and missed', () => {
    expect(judge(want, at([0, -0.1, 0.12, 0.02]), 0.12).map(j => j.mark)).toEqual(['right', 'early', 'late', 'right'])
    expect(judge(want, at([0, 0, 0, 0], [31, 34, 47, 36]), 0.12).map(j => j.mark)).toEqual(['right', 'wrong', 'right', 'right'])
    expect(judge(want, at([0, 0]), 0.12).map(j => j.mark)).toEqual(['right', 'right', 'missed', 'missed'])
    expect(percent(judge(want, at([0, 0.1]), 0.12))).toBe(38)
  })
  it('scores a played exercise end to end', () => {
    const e = EXERCISES.find(x => x.id === 'major')!, step = 30 / e.bpm
    const w = e.notes.map((n, i) => ({ midi: 28 + n![0] * 5 + n![1], time: 0.5 + i * step }))
    const played = w.map((n, i) => ({ m: i === 5 ? n.midi + 1 : n.midi, t: n.time + 0.15 + (i === 8 ? 0.12 : i === 11 ? -0.12 : 0.01), len: step * 0.8 })).filter((_, i) => i !== 14)
    const marks = judge(w, findNotes(play(played, { hat: 2 * step }), R), 0.15).map(j => j.mark)
    expect(marks).toEqual(w.map((_, i) => (i === 5 ? 'wrong' : i === 8 ? 'late' : i === 11 ? 'early' : i === 14 ? 'missed' : 'right')))
  })
  it('measures the delay, and refuses to guess', () => {
    for (const d of [0.02, 0.137, 0.42]) {
      const x = play([], { secs: 4, noise: 0.003 })
      for (const c of TEST_CLICKS) for (let i = 0; i < 0.03 * R; i++) x[Math.round((0.2 + c + d) * R) + i] += 0.08 * Math.sin((2 * Math.PI * 1500 * i) / R) * Math.exp(-i / (0.006 * R))
      expect(Math.abs(measureDelay(x, R, TEST_CLICKS.map(c => c + 0.2))! - d)).toBeLessThan(0.008)
    }
    expect(measureDelay(play([], { secs: 4, noise: 0.01 }), R, TEST_CLICKS)).toBeNull()
    expect(measureDelay(new Float32Array(4 * R), R, TEST_CLICKS)).toBeNull()
  })
})

describe('chords to a backing track', () => {
  const name = (c: number) => ['Am', 'F', 'C', 'G'][c]
  it('makes bars, ignores blips and survives drift', () => {
    const s = [0, 1, 2, 3, 0, 1, 2, 3].map((chord, i) => ({ chord, start: i * 2.04, end: (i + 1) * 2.04 }))
    expect(toBars([{ chord: -1, start: -1, end: 0 }, ...s], 120, name)).toBe('| Am | F | C | G |\n| Am | F | C | G |')
    expect(toBars([{ chord: 0, start: 0, end: 2 }, { chord: 1, start: 2, end: 3 }, { chord: 2, start: 3, end: 3.2 }, { chord: 3, start: 3.2, end: 4.1 }], 120, name)).toBe('| Am | F G |')
    expect(parseProgression(toBars(s, 120, name)).bars).toHaveLength(8)
  })
  it('finds the tempo of a drum pattern', () => {
    for (const bpm of [76, 96, 120, 140]) {
      const r = 22050, x = new Float32Array(r * 24), b = 60 / bpm
      for (let i = 0; i * b / 2 < 24; i++) { const loud = i % 4 === 0 ? 0.6 : i % 4 === 2 ? 0.5 : 0.15; for (let j = 0; j < 0.05 * r; j++) { const k = Math.round(i * b / 2 * r) + j; if (k < x.length) x[k] += loud * rnd() * Math.exp(-j / (0.01 * r)) } }
      expect(Math.abs(findTempo(x, r) - bpm), String(bpm)).toBeLessThanOrEqual(1)
    }
  })
  it('keeps the measured delay in saved data only when sensible', () => {
    expect(clean({ ...DEFAULTS, delay: 140 }).delay).toBe(140); expect(clean({ ...DEFAULTS, delay: 9000 }).delay).toBeNull()
  })
})
