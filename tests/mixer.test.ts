import { describe, expect, it } from 'vitest'
import { readMsg } from '../src/lib/band'
import { PART, collect, split, takeProject } from '../src/lib/mixer'
import { clean } from '../src/lib/store'
import { isBandTake } from '../src/lib/multi'

describe('band mixer', () => {
  it('sends a take in pieces and joins it again', () => {
    const x = Uint8Array.from({ length: PART * 2 + 5 }, (_, i) => i % 251)
    const parts = split('r1', x)
    expect(parts).toHaveLength(3)
    const box = new Map<number, Uint8Array>()
    expect(collect(box, parts[2])).toBeNull()
    expect(collect(box, parts[0])).toBeNull()
    expect(collect(box, parts[1])).toEqual(x)
  })
  it('makes one project with a track for each player', async () => {
    const p = takeProject([{ name: 'Jed', wav: new Uint8Array(50) }, { name: 'Ana', wav: new Uint8Array(60) }], 0)
    expect(p.tracks.map(t => t.name)).toEqual(['Jed', 'Ana'])
    expect(p.tracks.map(t => t.blob!.size)).toEqual([50, 60])
    expect(p.tracks[0].blob!.type).toBe('audio/wav')
  })
  it('keeps band takes apart from your own projects', () => {
    const p = takeProject([], 0)
    expect(isBandTake(p)).toBe(true)
    expect(isBandTake({ ...p, band: undefined })).toBe(true)
    expect(isBandTake({ ...p, band: undefined, name: 'Scratchpad' })).toBe(false)
  })
  it('checks what other devices send', () => {
    expect(readMsg({ t: 'mix', fx: { eq: [99], on: true }, level: 900 })).toMatchObject({ fx: { on: true, eq: [12, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, level: 200 })
    expect(readMsg({ t: 'me', name: 'x'.repeat(99), sound: 1, record: true })).toMatchObject({ sound: false, record: true, name: 'x'.repeat(30) })
    for (const raw of [{ t: 'part', id: 'a', i: 0, n: 1e9, data: new Uint8Array(1) }, { t: 'part', id: 'a', i: 5, n: 2, data: new Uint8Array(1) }, { t: 'part', id: 'a', i: 0, n: 1, data: 'no' }, { t: 'rec', on: true }]) expect(readMsg(raw)).toBeNull()
    expect(readMsg({ t: 'part', id: 'a', i: 0, n: 1, data: new ArrayBuffer(3) })).toMatchObject({ data: new Uint8Array(3) })
  })
  it('saves the player name and listening volume', () => {
    expect(clean({})).toMatchObject({ player: '', monitor: 100 })
    expect(clean({ player: 'Ana', monitor: 500 })).toMatchObject({ player: 'Ana', monitor: 200 })
  })
})
