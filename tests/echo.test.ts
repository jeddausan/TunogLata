import { describe, expect, it } from 'vitest'
import { onsets, roundTrip, total, verdict } from '../src/lib/echo'

describe('delay test', () => {
  it('finds where each beep starts', () => {
    const x = new Float32Array(3000)
    for (const at of [500, 1500]) for (let i = 0; i < 50; i++) x[at + i] = i % 2 ? 0.5 : -0.5
    expect(onsets(x, 1000, 10)).toEqual([10.5, 11.5])
    expect(onsets(new Float32Array(100), 1000, 0)).toEqual([])
  })
  it('matches each beep to the one sent before it and takes the middle', () => {
    expect(roundTrip([1, 2, 3, 4, 5], [1.04, 2.05, 3.3, 4.06, 5.05])).toBeCloseTo(50)
    expect(roundTrip([1, 2, 3, 4], [1.04])).toBeNull()
  })
  it('adds each device’s own delay only when both are measured', () => {
    expect(total(60, 40, 20)).toEqual({ ms: 60, whole: true })
    expect(total(60, null, 20)).toEqual({ ms: 30, whole: false })
  })
  it('says what the number means', () => {
    expect(verdict({ ms: 25, whole: true })).toMatch(/good enough/i)
    expect(verdict({ ms: 40, whole: true })).toMatch(/slow songs/i)
    expect(verdict({ ms: 90, whole: false })).toMatch(/too late/i)
    expect(verdict({ ms: 20, whole: false })).toMatch(/sound delay check/i)
  })
})
