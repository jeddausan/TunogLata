import { describe, expect, it } from 'vitest'
import { SOUNDS, fadeIn, fadeOut, gain, gate, keep, level, silence, squeeze, type Clip } from '../src/lib/edit'

const rate = 1000
const clip = (start = 1, secs = 2): Clip => ({ start, x: new Float32Array(secs * rate).fill(0.5) })

describe('editing a recording', () => {
  it('keeps only the chosen part, in the same place in time', () => {
    const k = keep(clip(), 1.5, 2, rate)!
    expect(k.start).toBeCloseTo(1.5)
    expect(k.x.length).toBe(500)
    expect(k.x[0]).toBe(0)
    expect(k.x[250]).toBe(0.5)
    expect(keep(clip(), 5, 6, rate)).toBeNull()
  })
  it('silences a part and leaves the rest and the original alone', () => {
    const c = clip(), s = silence(c, 1.5, 2, rate)
    expect([s.x[100], s.x[750], s.x[1500]]).toEqual([0.5, 0, 0.5])
    expect(c.x[750]).toBe(0.5)
  })
  it('fades in and out', () => {
    expect(fadeIn(clip(), 1, 2, rate).x[500]).toBeCloseTo(0.25)
    expect(fadeOut(clip(), 2, 3, rate).x[1999]).toBeCloseTo(0, 2)
  })
  it('never goes past full level when made louder', () => {
    expect(gain(clip(), 0, 9, rate, 4).x[10]).toBe(1)
  })
  it('turns down the noise between notes but not the notes', () => {
    const x = Float32Array.from({ length: 3000 }, (_, i) => (i % 2 ? 1 : -1) * (i >= 1000 && i < 2000 ? 0.5 : 0.01))
    const g = gate({ start: 0, x }, 0, 3, rate)
    expect(Math.abs(g.x[1500])).toBeCloseTo(0.5)
    expect(Math.abs(g.x[800])).toBeLessThan(0.002)
    expect(Math.abs(g.x[2900])).toBeLessThan(0.002)
  })
  it('leaves a steady note alone', () => {
    expect(gate(clip(), 1, 3, rate).x[1000]).toBeCloseTo(0.5)
  })
  it('does nothing with the compressor off, and the presets can all be told apart', () => {
    expect(squeeze(0)).toEqual({ threshold: -0, ratio: 1 })
    expect(new Set(Object.values(SOUNDS).map(s => JSON.stringify(s))).size).toBe(Object.keys(SOUNDS).length)
  })
  it('levels both sides of a mix together', () => {
    const [l, r] = level([new Float32Array([0.4]), new Float32Array([0.2])])
    expect(l[0]).toBeCloseTo(0.89)
    expect(r[0]).toBeCloseTo(0.445)
  })
})
