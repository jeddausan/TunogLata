import { describe, expect, it } from 'vitest'
import { TUNINGS, midiToFreq, readPitch, noteName, octave } from '../src/lib/music'
import { Smoother, detectPitch } from '../src/lib/pitch'
import { DEFAULT_METRO, Sequencer, clickOffsets, TapTempo, trainedBpm, type MetroConfig } from '../src/lib/rhythm'
import { DEFAULTS, clean, parseBackup } from '../src/lib/store'

const N = 8192
function pluck(freq: number, rate: number, amps: number[], noise = 0, inharm = 0) {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  return Float32Array.from({ length: N }, (_, i) => {
    const t = i / rate
    let s = noise * rnd()
    amps.forEach((a, k) => { const h = k + 1; s += a * Math.exp(-t * h * 0.8) * Math.sin(2 * Math.PI * freq * h * Math.sqrt(1 + inharm * h * h) * t + k * 1.3) })
    return s * 0.1
  })
}
const cents = (a: number, b: number) => 1200 * Math.log2(a / b)

describe('pitch detection', () => {
  const allNotes = [...new Set(TUNINGS.flatMap(t => t.notes))]
  for (const rate of [44100, 48000]) for (const [label, amps] of [
    ['full bass', [1, 0.7, 0.4, 0.3, 0.2]],
    ['phone mic that barely hears the lowest partial', [0.05, 0.6, 1, 0.5, 0.4, 0.2]],
  ] as const) it(`every string of every tuning within 1 cent: ${label}, ${rate}`, () => {
    for (const m of allNotes) for (const off of [-30, 0, 17]) {
      const f = midiToFreq(m + off / 100)
      const p = detectPitch(pluck(f, rate, [...amps], 0.02), rate)
      expect(p, `midi ${m}`).not.toBeNull()
      expect(Math.abs(cents(p!.freq, f)), `midi ${m} ${off}`).toBeLessThan(1)
    }
  })
  it('stays within 3 cents with stiff-string overtones', () => {
    for (const m of [23, 28, 33, 38, 43]) {
      const f = midiToFreq(m)
      expect(Math.abs(cents(detectPitch(pluck(f, 48000, [1, 0.7, 0.4, 0.2], 0, 0.0001), 48000)!.freq, f))).toBeLessThan(3)
    }
  })
  it('ignores silence and noise', () => {
    expect(detectPitch(new Float32Array(N), 48000)).toBeNull()
    expect(detectPitch(pluck(100, 48000, [], 1), 48000)).toBeNull()
  })
  it('smoother ignores one stray reading but follows a real change', () => {
    const s = new Smoother()
    for (let i = 0; i < 5; i++) s.push(41.2)
    expect(s.push(82.4)).toBe(41.2)
    s.push(82.4); expect(s.push(82.4)).toBe(82.4)
  })
})

describe('tuning', () => {
  const bass = TUNINGS[0].notes
  it('names notes', () => { expect(noteName(23) + octave(23)).toBe('B0'); expect(noteName(28) + octave(28)).toBe('E1') })
  it('finds the string by itself', () => { expect(readPitch(54, 440, bass, null)).toMatchObject({ stringIndex: 1, target: 33 }) })
  it('names other notes when no string is near', () => { expect(readPitch(440, 440, bass, null)).toMatchObject({ stringIndex: null, target: 69 }) })
  it('folds an octave when a string is locked', () => { expect(readPitch(82.41, 440, bass, 0).cents).toBeCloseTo(0, 0) })
  it('shows a string that is far off when locked', () => { expect(readPitch(midiToFreq(31), 440, bass, 0).cents).toBeCloseTo(300, 0) })
  it('follows A4 calibration', () => { expect(readPitch(54, 432, bass, 1).cents).toBeCloseTo(0, 1) })
})

describe('metronome', () => {
  const run = (over: Partial<MetroConfig>, until: number) => {
    let c = { ...DEFAULT_METRO, bpm: 120, ...over }
    return new Sequencer(0, () => c, bpm => { c = { ...c, bpm } }).advance(until)
  }
  it('does not drift over ten minutes', () => {
    const k = run({ bpm: 137 }, 600)
    k.forEach((x, i) => expect(Math.abs(x.time - i * 60 / 137)).toBeLessThan(1e-6))
  })
  it('places accents and subdivisions', () => {
    const k = run({ sub: 'triplets' }, 2)
    expect(k).toHaveLength(12)
    expect(k[1].time).toBeCloseTo(0.5 / 3)
    expect(k.filter(x => x.sub === 0).map(x => x.level)).toEqual([2, 1, 1, 1])
  })
  it('trainer speeds up on schedule and stops at the target', () => {
    const k = run({ trainer: { on: true, step: 10, everyBars: 2, target: 135 } }, 30).filter(x => x.beat === 0)
    expect(k.slice(0, 7).map(x => x.bpm)).toEqual([120, 120, 130, 130, 135, 135, 135])
    expect(trainedBpm(100, { on: true, step: 7, everyBars: 1, target: 95 })).toBe(95)
  })
  it('swings the off-beats', () => {
    expect(clickOffsets('eighths', 0)).toEqual([0, 0.5]); expect(clickOffsets('eighths', 1)[1]).toBeCloseTo(2 / 3)
    expect(clickOffsets('sixteenths', 1)[1]).toBeCloseTo(1 / 3); expect(clickOffsets('triplets', 1)[1]).toBeCloseTo(1 / 3)
    expect(clean({ metro: { ...DEFAULT_METRO, sub: 'swing' } }).metro).toMatchObject({ sub: 'eighths', swing: 1 })
  })
  it('silences the right bars', () => {
    expect(run({ silent: { on: true, play: 2, mute: 1 } }, 12).filter(x => x.beat === 0).map(x => x.silent)).toEqual([false, false, true, false, false, true])
  })
  it('tap tempo', () => {
    const t = new TapTempo()
    expect(t.tap(0)).toBeNull(); t.tap(500); expect(t.tap(1000)).toBe(120)
    expect(t.tap(9000)).toBeNull()
  })
})

describe('saved data', () => {
  it('survives broken data', () => {
    expect(clean(null)).toEqual(DEFAULTS)
    expect(clean({ metro: { beats: ['x'], bpm: 9999, sub: 'zzz' }, presets: 'no', customTunings: [{ notes: [999] }] }).metro).toMatchObject({ bpm: 300, beats: [2, 1, 1, 1], sub: 'none' })
  })
  it('restores a backup and refuses other files', () => {
    const d = { ...DEFAULTS, a4: 442 }
    expect(parseBackup(JSON.stringify({ app: 'tunoglata', data: d }))).toEqual(d)
    expect(() => parseBackup('{"a":1}')).toThrow()
  })
})
