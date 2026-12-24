import { describe, expect, it } from 'vitest'
import { FILE_RATE, LiveHarmony, analyse, chordName, keyName, relative } from '../src/lib/harmony'

let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

/** Small synthetic band: bass, a chord instrument with overtones, and noise-burst drums. */
function band(bars: number[][], secs: number, rate: number, { detune = 0, drums = 0.15, bass = true } = {}) {
  const out = new Float32Array(Math.floor(bars.length * secs * rate))
  const add = (midi: number, t0: number, len: number, amp: number, overtones: number[]) => {
    const f = 440 * 2 ** ((midi + detune - 69) / 12)
    const a = Math.floor(t0 * rate), n = Math.floor(len * rate)
    overtones.forEach((o, h) => { const w = (2 * Math.PI * f * (h + 1)) / rate, ph = rnd() * 3; for (let i = 0; i < n && a + i < out.length; i++) out[a + i] += amp * o * Math.exp((-i / rate) * 1.2) * Math.sin(w * i + ph) })
  }
  bars.forEach((notes, b) => {
    if (bass) for (let q = 0; q < 2; q++) add(notes[0] - 24, b * secs + (q * secs) / 2, secs / 2, 0.25, [1, 0.6, 0.35, 0.2])
    for (const n of notes) add(n, b * secs, secs, 0.12, [1, 0.5, 0.33, 0.2, 0.12])
    for (let q = 0; q < 4; q++) for (let i = 0; i < 0.06 * rate; i++) { const at = Math.floor((b * secs + (q * secs) / 4) * rate) + i; if (at < out.length) out[at] += drums * rnd() * Math.exp(-i / (0.015 * rate)) }
  })
  return out
}
const M = (r: number) => [r, r + 4, r + 7], m = (r: number) => [r, r + 3, r + 7]

describe('key and chords from a recording', () => {
  const cases: [string, number[][], string, string[]][] = [
    ['pop in G', [M(55), M(62), m(64), M(60)], 'G major', ['G', 'D', 'Em', 'C']],
    ['minor pop', [m(57), M(53), M(60), M(55)], 'A minor', ['Am', 'F', 'C', 'G']],
    ['minor with major V', [m(62), m(55), M(57), m(62)], 'D minor', ['Dm', 'Gm', 'A', 'Dm']],
    ['jazz 2-5-1', [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [60, 64, 67, 71]], 'C major', ['Dm7', 'G7', 'Cmaj7']],
    ['flat key', [M(63), M(56), M(58), M(63)], 'E♭ major', ['E♭', 'A♭', 'B♭', 'E♭']],
  ]
  for (const [name, bars, key, chords] of cases) for (const detune of [0, -0.35]) it(`${name}, detuned ${detune}`, async () => {
    const r = (await analyse(band([...bars, ...bars], 2, FILE_RATE, { detune }), FILE_RATE))!
    // Am F C G is also C major: accept the relative key only if listed as an alternative.
    const names = [keyName(r.key!), ...r.others.map(keyName)]
    if (name === 'minor pop') expect(names).toContain(key); else expect(names[0]).toBe(key)
    const got = r.segments.filter(s => s.end - s.start > 0.4).map(s => chordName(s.chord, r.key))
    const want = [...chords, ...chords].filter((c, i, a) => c !== a[i - 1])
    expect(got).toEqual(want)
    r.segments.filter(s => s.end - s.start > 0.4).forEach((s, i) => { if (i && name !== 'jazz 2-5-1') expect(Math.abs(s.start / 2 - Math.round(s.start / 2))).toBeLessThan(0.15) })
    expect(Math.abs(r.cents - detune * 100)).toBeLessThan(6)
  })
  it('silence gives no key', async () => {
    const r = (await analyse(new Float32Array(FILE_RATE * 3), FILE_RATE))!
    expect(r.key).toBeNull(); expect(r.segments.every(s => s.chord < 0)).toBe(true)
  })
})

describe('live listening', () => {
  it('names chords and finds the key', () => {
    const rate = 48000, live = new LiveHarmony(), seen: string[] = []
    const x = band([M(55), M(62), m(64), M(60)], 2, rate, { bass: false, drums: 0 })
    for (let t = 16384; t < x.length; t += 4800) { live.push(x.subarray(t - 16384, t), rate, 0.1); seen.push(chordName(live.chord, null)) }
    expect(seen.filter((c, i) => c === seen[i + 3] && c !== seen[i - 1])).toEqual(['G', 'D', 'Em', 'C'])
    expect(keyName(live.key()![0])).toBe('G major')
  })
  it('relative keys pair up', () => { expect(keyName(relative({ root: 0, minor: false }))).toBe('A minor'); expect(keyName(relative({ root: 4, minor: true }))).toBe('G major') })
})
