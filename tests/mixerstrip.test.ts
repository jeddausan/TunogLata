import { describe, expect, it } from 'vitest'
import { FLAT, cleanStrip } from '../src/lib/strip'
import { readMsg } from '../src/lib/band'
import { clean } from '../src/lib/store'

describe('mixer channel', () => {
  it('keeps settings inside the range of each control', () => {
    expect(cleanStrip({ pad: true, gain: 99, high: -99, pan: 'x' })).toEqual({ ...FLAT, pad: true, gain: 24, high: -15 })
    expect(cleanStrip(undefined)).toEqual(FLAT)
    expect(clean({}).strip).toEqual(FLAT)
    expect(clean({}).master).toBe(100)
  })
  it('leaves a member’s input and output alone unless the leader picks one', () => {
    const m = readMsg({ t: 'mix', fx: clean({}).fx, level: 80, strip: { gain: 3 }, input: null, output: 'speakers' })
    expect(m).toMatchObject({ t: 'mix', level: 80, strip: { ...FLAT, gain: 3 }, input: null, output: 'speakers' })
  })
  it('checks what another device says about itself', () => {
    const m = readMsg({ t: 'me', name: 'Ana', inputs: [{ id: 'a', name: 'USB' }, { id: 1 }, null], outputs: null })
    expect(m).toMatchObject({ inputs: [{ id: 'a', name: 'USB' }], outputs: null, strip: FLAT, live: false })
    expect(readMsg({ t: 'peak', db: 999 })).toEqual({ t: 'peak', db: 20 })
    expect(readMsg({ t: 'peak', db: 'loud' })).toBeNull()
  })
})
