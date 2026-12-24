import { describe, expect, it } from 'vitest'
import { loudness, overdub, picture, stamp, type Track } from '../src/lib/multi'
import { VOICINGS, fingers, findShape, keyChords, chordLabel, shapeOf } from '../src/lib/voicing'
import { FX_PRESETS, BANDS } from '../src/lib/fx'
import { TUNINGS } from '../src/lib/music'
import { DEFAULTS, clean } from '../src/lib/store'
import { STYLES, stepTime } from '../src/lib/styles'

const track = (o: Partial<Track>): Track => ({ id: 'a', name: '', kind: 'bass', mute: false, solo: false, volume: 0.8, start: 0, blob: null, ...o })
describe('multi-track', () => {
  it('mute and solo', () => {
    const a = track({}), b = track({ solo: true }), c = track({ mute: true, solo: true })
    expect([a, b, c].map(t => loudness(t, [a, b, c]))).toEqual([0, 0.8, 0]); expect(loudness(a, [a])).toBe(0.8)
  })
  it('records over only the part it covers', () => {
    const one = (n: number, v: number) => new Float32Array(n).fill(v)
    const r = overdub({ start: 1, x: one(4000, 0.5) }, { start: 2, x: one(1000, 0.9) }, 1000)
    expect(r.start).toBe(1); expect(r.x.length).toBe(4000); expect(r.x[500]).toBe(0.5); expect(r.x[1500]).toBeCloseTo(0.9); expect(r.x[2500]).toBe(0.5)
    const far = overdub({ start: 3, x: one(1000, 0.5) }, { start: 0, x: one(1000, 0.9) }, 1000)
    expect(far.start).toBe(0); expect(far.x.length).toBe(4000); expect(far.x[2000]).toBe(0)
  })
  it('draws a track in its place on the timeline', () => {
    const p = picture(new Float32Array(1000).fill(0.4), 1, 1000, 4, 4); expect(p).toEqual([0, 1, 0, 0]); expect(stamp(134.359)).toBe('02:14.35')
  })
})
describe('chord shapes', () => {
  it('names the chords of a key', () => {
    expect(keyChords(0, false).map(c => chordLabel(c, 0, false))).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5'])
    expect(keyChords(9, true).map(c => chordLabel(c, 9, true))).toEqual(['Am7', 'Bm7b5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7'])
  })
  it('every chord in every key has reachable shapes on 4, 5, 6-string bass and guitar', () => {
    for (const id of ['bass4', 'bass5', 'bass6', 'guitar']) { const t = TUNINGS.find(x => x.id === id)!.notes
      for (let root = 0; root < 12; root++) for (const c of keyChords(root, false)) for (const v of VOICINGS) {
        const s = findShape(c.root, c.notes, v.id, t), f = s.map(x => x[1]).filter(x => x)
        expect(s.length, `${id} ${root} ${c.numeral} ${v.id}`).toBeGreaterThanOrEqual(3)
        expect(Math.max(...f, 0) - Math.min(...f, 99)).toBeLessThanOrEqual(4)
        expect(new Set(s.map(x => x[0])).size).toBe(s.length)
        for (const [k, fr] of s) expect(c.notes.map(n => (n + c.root) % 12)).toContain((t[k] + fr) % 12)
      } }
    expect(shapeOf([0, 4, 7, 11], 'drop2')).toEqual([-5, 0, 4, 11]); expect(fingers([[0, 3], [1, 2], [2, 0]])).toEqual([2, 1, 0])
  })
})
describe('effects and sequencer data', () => {
  it('presets are complete', () => { for (const p of Object.values(FX_PRESETS)) { expect(p.eq).toHaveLength(BANDS.length); expect(p.eq.every(v => Math.abs(v) <= 12)).toBe(true) } })
  it('cleans saved settings', () => {
    expect(clean({ fx: { eq: [99, 'x'], reverb: { decay: 900 }, delay: { feedback: 200 } } }).fx).toMatchObject({ eq: [12, 0, 0, 0, 0, 0, 0, 0, 0, 0], reverb: { decay: 5 }, delay: { feedback: 85 } })
    expect(clean({ prog: [0, 9, 3] }).prog).toEqual([0, 3]); expect(clean(DEFAULTS)).toEqual(DEFAULTS)
  })
  it('keeps 32-step patterns and upgrades old ones', () => {
    const old = { bpm: 90, root: 4, data: { drums: { kick: [true] }, bass: [0], swing: 8 } }
    expect(clean({ groove: old }).groove.data).toMatchObject({ steps: 16, amount: 1 })
    expect(clean({ groove: { ...old, data: { ...old.data, steps: 32 } } }).groove.data.bass).toHaveLength(32)
    for (const s of STYLES) expect(JSON.stringify(clean({ groove: { bpm: 100, root: 0, data: s.groove } }).groove.data)).toBe(JSON.stringify(s.groove))
    expect(stepTime(1, 60, 16, 0.5)).toBeCloseTo(0.25 + 0.25 / 6)
  })
})
