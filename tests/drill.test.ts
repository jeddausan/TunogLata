import { describe, expect, it } from 'vitest'
import { doubleTime, findBeats, gridBpm, halfTime, mixClick, shiftBar, snap } from '../src/lib/beats'
import { markName, nextSpeed, sectionEnd } from '../src/lib/drill'
import { clean } from '../src/lib/store'

const R = 22050
/** Drums with a kick on 1 and 3 (louder on 1), a snare on 2 and 4 and eighth-note hats, over a held bass. */
function band(beats: number[], secs: number) {
  const x = new Float32Array(R * secs); let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  const add = (t: number, len: number, f: (s: number) => number) => { for (let i = 0; i < len * R; i++) { const j = Math.round(t * R) + i; if (j < x.length) x[j] += f(i / R) } }
  beats.forEach((t, i) => {
    if (i % 2 === 0) add(t, 0.15, s => (i % 4 ? 0.35 : 0.7) * Math.sin(2 * Math.PI * 60 * s) * Math.exp(-s * 25)); else add(t, 0.1, s => 0.3 * rnd() * Math.exp(-s * 40))
    const next = beats[i + 1] ?? t + 0.5
    for (const h of [t, (t + next) / 2]) add(h, 0.03, s => 0.08 * rnd() * Math.exp(-s * 120))
  })
  for (let i = 0; i < x.length; i++) x[i] += 0.12 * Math.sin((2 * Math.PI * 82.4 * i) / R)
  return x
}
const far = (got: number[], want: number[]) => want.map(t => Math.min(...got.map(g => Math.abs(g - t)))).sort((a, b) => a - b)

describe('click that follows the song', () => {
  it('finds each beat and beat 1 at several tempos', () => {
    for (const bpm of [76, 84, 92, 100, 110, 120, 128, 140]) {
      const beats = Array.from({ length: Math.floor((30 * bpm) / 60) }, (_, i) => 0.7 + (i * 60) / bpm), g = findBeats(band(beats, 32), R), d = far(g.times, beats)
      expect(gridBpm(g), String(bpm)).toBeGreaterThan(bpm - 2); expect(gridBpm(g)).toBeLessThan(bpm + 2)
      expect(d[Math.floor(d.length * 0.95)], String(bpm)).toBeLessThan(0.02)
      const one = g.times.filter((_, i) => i % 4 === g.first); expect(far(one, beats.filter((_, i) => i % 4 === 0))[7], `one ${bpm}`).toBeLessThan(0.02)
      expect(g.sure).toBe(true)
    }
  })
  it('stays with a band that speeds up', () => {
    const beats = [0.5]; while (beats[beats.length - 1] < 58) beats.push(beats[beats.length - 1] + 60 / (100 + beats[beats.length - 1] / 6))
    const d = far(findBeats(band(beats, 60), R).times, beats); expect(d[Math.floor(d.length * 0.95)]).toBeLessThan(0.025)
  })
  it('half, double, beat 1 and silence', () => {
    const g = { times: Array.from({ length: 17 }, (_, i) => i * 0.5), first: 1, sure: true }
    expect(gridBpm(halfTime(g))).toBe(60); expect(halfTime(g).times[halfTime(g).first]).toBe(0.5)
    expect(gridBpm(doubleTime(g))).toBe(240); expect(doubleTime(g).times[doubleTime(g).first]).toBe(0.5)
    expect(shiftBar(g).first).toBe(2); expect(snap(1.1, g)).toBe(1); expect(snap(1.1, null)).toBe(1.1)
    expect(() => findBeats(new Float32Array(R * 3), R)).not.toThrow(); expect(() => findBeats(new Float32Array(10), R)).not.toThrow()
  })
  it('puts the click exactly on the beat', () => {
    const [y] = mixClick([new Float32Array(44100)], 44100, { times: [0.25, 0.5], first: 0, sure: true })
    expect(y.findIndex(v => Math.abs(v) > 0.05) / 44100).toBeCloseTo(0.25, 2); expect(Math.max(...y.subarray(11025, 13000))).toBeGreaterThan(Math.max(...y.subarray(22050, 24000)))
  })
})
describe('loop practice', () => {
  it('speeds up to the target and stops there', () => {
    const file = Array.from({ length: 23 }, (_, i) => 40 + i * 5); let s = 60; const seen = [s]; for (let i = 0; i < 6; i++) seen.push(s = nextSpeed(s, 10, 95, file))
    expect(seen).toEqual([60, 70, 80, 90, 95, 95, 95])
    expect(nextSpeed(50, 5, 100, [50, 75, 100, 125])).toBe(75); expect(nextSpeed(75, 5, 100, [50, 75, 100, 125])).toBe(100)
  })
  it('names and ends sections', () => {
    const m = [{ t: 0, name: 'Verse' }, { t: 10, name: 'Verse 2' }]
    expect(markName('Verse', m)).toBe('Verse 3'); expect(markName('Solo', m)).toBe('Solo'); expect(sectionEnd(m, 0, 60)).toBe(10); expect(sectionEnd(m, 1, 60)).toBe(59.6)
  })
  it('cleans saved sections', () => {
    const d = clean({ drills: { abc: { marks: [{ t: 9, name: 'B' }, { t: 'x' }, { t: 2, name: 'A' }], bpm: 900 }, 'bad key!': {} }, train: { count: 'nope', step: 1 } })
    expect(d.drills).toEqual({ abc: { marks: [{ t: 2, name: 'A' }, { t: 9, name: 'B' }], bpm: 240 } }); expect(d.train).toEqual({ count: 'off', from: 60, step: 5, to: 100 })
  })
})
