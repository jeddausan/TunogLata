import { describe, expect, it } from 'vitest'
import { evened, loudMix, presence } from '../src/lib/edit'
import { FLAT, autoGain } from '../src/lib/strip'
import { clean } from '../src/lib/store'

const tone = (amp: number, n = 8000) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 3))

describe('auto level', () => {
  it('brings a quiet input up and a loud one down', () => {
    expect(autoGain(-24, FLAT, false)).toBe(12)
    expect(autoGain(-6, FLAT, false)).toBe(-6)
  })
  it('takes the gain already set out of what was measured', () => expect(autoGain(-12, { ...FLAT, gain: 12 }, true)).toBe(12))
  it('says when it can’t help', () => {
    expect(autoGain(0, FLAT, false)).toBe('hot')
    expect(autoGain(-100, FLAT, false)).toBe('quiet')
  })
})
describe('final mix', () => {
  it('evens out tracks and leaves silent ones alone', () => {
    const levels = [presence(tone(0.5), 8000), presence(tone(0.25), 8000), 0]
    const v = evened(levels)
    expect(levels[0] * v[0]).toBeCloseTo(levels[1] * v[1])
    expect(v[2]).toBe(0.8)
  })
  it('gets louder without clipping', () => {
    const [out] = loudMix([tone(0.05)], 8000)
    expect(presence(out, 8000)).toBeGreaterThan(0.1)
    expect(Math.max(...loudMix([tone(1)], 8000)[0])).toBeLessThanOrEqual(0.89)
  })
})
describe('saved mixes', () => {
  it('survive reloading, and bad data is made safe', () => {
    expect(clean({}).mixes).toEqual([])
    const [m] = clean({ mixes: [{ name: 'Gig', main: 70, channels: [{ who: 'Ana', strip: { gain: 99, mute: true }, level: 120 }] }] }).mixes
    expect(m).toMatchObject({ name: 'Gig', main: 70 })
    expect(m.channels[0]).toMatchObject({ who: 'Ana', level: 120, strip: { gain: 24, mute: true } })
  })
})
