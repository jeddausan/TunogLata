import { describe, expect, it } from 'vitest'
import { bestOffset, merge, newCode, readMsg, summary } from '../src/lib/band'
import { barShift } from '../src/lib/rhythm'
import { DEFAULTS, clean } from '../src/lib/store'

const data = (o: object) => clean({ ...DEFAULTS, ...o })
const song = (id: string, title: string, body = 'Am F') => ({ id, title, artist: '', bpm: 90, body, shift: 0, key: '' })

describe('play together', () => {
  it('makes 6 digit codes', () => { for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{6}$/) })
  it('trusts the quickest round trip for the clock difference', () => {
    // Guest clock is 1000 behind the host.
    expect(bestOffset([{ a: 0, b: 1300, c: 400 }, { a: 500, b: 1510, c: 520 }])).toBe(1000)
  })
  it('lines up to the leader by the shortest way', () => {
    // 4 beats of 0.5 s. My beat 1 is due at 10.0; the leader's beat 1 at 10.1.
    expect(barShift(10, 1, 4, 0.5, 10.1, 1)).toBeCloseTo(0.1)
    // Same moment described by the leader's beat 3.
    expect(barShift(10, 1, 4, 0.5, 11.1, 3)).toBeCloseTo(0.1)
    // A whole bar apart is already lined up.
    expect(barShift(10, 0, 4, 0.5, 12, 0)).toBeCloseTo(0)
  })
  it('adds without replacing', () => {
    const mine = data({ songs: [song('a', 'One')], setlists: [] })
    const theirs = { songs: [song('a', 'One', 'C G'), song('b', 'Two')], setlists: [{ id: 's', name: 'Gig', songs: ['a', 'b'] }], grooves: [] }
    const { patch, added } = merge(mine, theirs)
    expect(patch.songs.map(s => s.title)).toEqual(['One', 'One', 'Two'])
    expect(patch.songs[0].body).toBe('Am F')
    expect(patch.setlists[0].songs).toEqual([patch.songs[1].id, 'b'])
    expect(summary(added)).toBe('2 songs, 1 setlist')
    // Sending the same things again adds nothing.
    expect(summary(merge({ ...mine, ...patch }, theirs).added)).toBe('')
  })
  it('ignores junk and cleans what it keeps', () => {
    for (const raw of [null, 5, {}, { t: 'nope' }, { t: 'beat', at: 'x' }, { t: 'song', title: 4 }]) expect(readMsg(raw), JSON.stringify(raw)).toBeNull()
    const m = readMsg({ t: 'stuff', songs: [{ title: 'x', bpm: 9999 }], setlists: 'no', grooves: null })
    expect(m).toMatchObject({ t: 'stuff', setlists: [], grooves: [] })
    expect(m!.t === 'stuff' && m!.songs[0].bpm).toBe(300)
  })
})
