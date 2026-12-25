import { describe, expect, it } from 'vitest'
import { EARLY, countBeats, shownBeat, takeStart } from '../src/lib/countin'
import { heardKey, heardSheet, heardTempo } from '../src/lib/heard'
import { overdub, redoPlan } from '../src/lib/multi'
import { matched, presence } from '../src/lib/edit'
import { readMsg } from '../src/lib/band'
import { DEFAULT_METRO } from '../src/lib/rhythm'
import { T } from '../src/lib/harmony'
import { isChordLine, transposeSheet } from '../src/lib/theory'
import { clean } from '../src/lib/store'

const metro = { ...DEFAULT_METRO, bpm: 120 } // four beats of half a second
const tone = (n: number, v: number, hz = 200, rate = 1000) => Float32Array.from({ length: n }, (_, i) => v * Math.sin((2 * Math.PI * hz * i) / rate))

describe('count-in for band recordings', () => {
  it('clicks one bar before the take and then stops', () => {
    const k = countBeats(metro, -9, 9, false)
    expect(k.map(x => x.time)).toEqual([-2, -1.5, -1, -0.5])
    expect(k.map(x => x.level)).toEqual([2, 1, 1, 1])
  })
  it('goes on clicking through the take when asked', () => {
    expect(countBeats(metro, -0.6, 1.1, true).map(x => x.time)).toEqual([-0.5, 0, 0.5, 1])
  })
  it('gives every beat once when asked in small steps', () => {
    const all: number[] = []
    for (let i = -300; i < 300; i++) all.push(...countBeats(metro, i / 100, (i + 1) / 100, true).map(x => x.time))
    expect(all).toEqual(Array.from({ length: 10 }, (_, i) => -2 + i / 2))
  })
  it('counts beats that are off in the metronome too, but not during the take', () => {
    const quiet = { ...metro, beats: [2, 0, 0, 0] as (0 | 1 | 2)[] }
    expect(countBeats(quiet, -2, 0, true).every(k => k.level > 0)).toBe(true)
    expect(countBeats(quiet, 0, 2, true).map(k => k.level)).toEqual([2, 0, 0, 0])
  })
  it('shows 1, 2, 3, 4 and nothing outside the count', () => {
    expect([-2.1, -2, -1.2, -0.1, 0].map(t => shownBeat(metro, t))).toEqual([null, 1, 2, 4, null])
  })
  it('leaves a whole bar, and time for the others to hear about it', () => {
    expect(takeStart(null, 10, metro)).toBeGreaterThanOrEqual(10 + 2 + 0.5)
    expect(takeStart(null, 10, { ...metro, bpm: 300, beats: [2] })).toBeGreaterThanOrEqual(11.5)
  })
  it('starts on a bar of a metronome that is already playing', () => {
    // Beat 3 of 4 falls at 10.2, so bars start at 11.2, 13.2 and so on.
    expect(takeStart({ next: 10.2, beat: 2 }, 10, metro)).toBeCloseTo(13.2)
    // The bar has just run out: the next beat is a first beat.
    expect(takeStart({ next: 10.2, beat: 4 }, 10, metro)).toBeCloseTo(12.2)
  })
  it('keeps a note played slightly early', () => { expect(EARLY).toBeGreaterThan(0.05); expect(EARLY).toBeLessThan(0.2) })
  it('checks the count another device sends, and still understands older versions', () => {
    expect(readMsg({ t: 'rec', id: 'a', on: true, at: 5 })).toEqual({ t: 'rec', id: 'a', on: true, at: 5, count: null })
    expect(readMsg({ t: 'rec', id: 'a', on: true, at: 5, count: { metro: { ...metro, bpm: 9999 }, click: 'all' } })).toMatchObject({ count: { metro: { bpm: 300 }, click: 'all' } })
    expect(readMsg({ t: 'rec', id: 'a', on: true, at: 5, count: { metro, click: 'loud' } })).toMatchObject({ count: null })
  })
  it('remembers the choice', () => {
    expect(clean({}).bandCount).toBe('in')
    expect(clean({ bandCount: 'all' }).bandCount).toBe('all')
    expect(clean({ bandCount: 7 }).bandCount).toBe('in')
  })
})

describe('redoing a section', () => {
  it('fades between the old and the new sound without a gap', () => {
    const flat = (n: number, v: number) => new Float32Array(n).fill(v)
    const { x } = overdub({ start: 0, x: flat(4000, 0.5) }, { start: 1, x: flat(1000, 0.9) }, 1000)
    expect(Math.min(...x)).toBeGreaterThanOrEqual(0.499)
    expect(x[1500]).toBeCloseTo(0.9); expect(x[999]).toBe(0.5); expect(x[2000]).toBe(0.5)
  })
  it('makes the new part about as loud as the old one', () => {
    const quiet = matched(tone(3000, 0.4), tone(1000, 0.1), 1000, 1000)
    expect(presence(quiet, 1000)).toBeCloseTo(presence(tone(3000, 0.4), 1000), 1)
    const loud = matched(tone(3000, 0.1), tone(1000, 0.8), 1000, 1000)
    expect(presence(loud, 1000)).toBeCloseTo(presence(tone(3000, 0.1), 1000), 1)
  })
  it('compares with the whole take when the old part was silent', () => {
    const old = tone(3000, 0.4); old.fill(0, 1000, 2000)
    expect(presence(matched(old, tone(1000, 0.1), 1000, 1000), 1000)).toBeCloseTo(presence(old, 1000), 1)
  })
  it('never clips, and leaves silence alone', () => {
    const spiky = tone(1000, 0.05); spiky[500] = 0.9
    expect(Math.max(...matched(tone(3000, 0.9), spiky, 0, 1000).map(Math.abs))).toBeLessThanOrEqual(1)
    expect(Math.max(...matched(tone(3000, 0.4), new Float32Array(1000), 0, 1000))).toBe(0)
  })
  it('plays the music before the part, or counts in when there is hardly any', () => {
    expect(redoPlan(10, 2)).toEqual({ start: 7, count: 0 })
    expect(redoPlan(2.5, 2)).toEqual({ start: 0, count: 0 })
    expect(redoPlan(0, 2)).toEqual({ start: 0, count: 2 })
    expect(redoPlan(1, 2)).toEqual({ start: 0, count: 2 })
  })
})

describe('chords heard, for the songbook', () => {
  const G = 7 * T, D = 2 * T, Em = 4 * T + 1, Bb = 10 * T, list = (...c: number[]) => c.map(chord => ({ chord, secs: 2 }))
  it('writes four chords to a line that the songbook can read and transpose', () => {
    const text = heardSheet(list(G, D, Em, G, D), { root: 7, minor: false })
    expect(text).toBe('G   D   Em  G\nD')
    expect(isChordLine(text.split('\n')[0])).toBe(true)
    expect(transposeSheet(text, 2).split('\n')[0].split(/\s+/)).toEqual(['A', 'E', 'F#m', 'A'])
  })
  it('leaves out blips and joins what they split', () => {
    expect(heardSheet([{ chord: G, secs: 2 }, { chord: D, secs: 0.3 }, { chord: G, secs: 2 }, { chord: Em, secs: 1 }], null)).toBe('G   Em')
  })
  it('uses plain letters for flats', () => { expect(heardSheet(list(Bb), { root: 5, minor: false })).toBe('Bb'); expect(heardKey({ root: 10, minor: true })).toBe('Bb minor'); expect(heardKey(null)).toBe('') })
  it('gives a tempo only when the beat is clear', () => {
    const rate = 48000, x = new Float32Array(rate * 20)
    for (let t = 0; t < 20; t += 0.6) for (let i = 0; i < 1500; i++) x[Math.round(t * rate) + i] = 0.8 * Math.exp(-i / 300) * Math.sin(i / 8)
    expect(Math.abs(heardTempo(x, rate) - 100)).toBeLessThanOrEqual(1)
    expect(heardTempo(new Float32Array(rate * 20), rate)).toBe(0)
    expect(heardTempo(x.slice(0, rate * 5), rate)).toBe(0)
  })
})
