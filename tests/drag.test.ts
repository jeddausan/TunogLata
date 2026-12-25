import { describe, expect, it } from 'vitest'
import { closes, follow, project, settle, speed } from '../src/lib/drag'

describe('dragging a pop-up down', () => {
  it('stays under the finger going down, and resists more and more going up', () => {
    expect(follow(120, 800)).toBe(120)
    const a = follow(-50, 800), b = follow(-100, 800), c = follow(-150, 800)
    expect(a).toBeLessThan(0); expect(a).toBeGreaterThan(-50)
    expect(Math.abs(c - b)).toBeLessThan(Math.abs(b - a))
  })
  it('closes when let go past half way', () => { expect(closes(420, 0, 800)).toBe(true); expect(closes(300, 0, 800)).toBe(false) })
  it('closes on a short flick down, and stays on a flick up', () => {
    expect(closes(60, 1200, 800)).toBe(true)
    expect(closes(500, -1200, 800)).toBe(false)
  })
  it('throws further the faster it is let go', () => { expect(project(0)).toBe(0); expect(project(1000)).toBeCloseTo(499, 0) })
  it('measures speed from the last moment, not the whole drag', () => {
    expect(speed([{ t: 0, y: 0 }, { t: 500, y: 300 }, { t: 540, y: 300 }, { t: 620, y: 300 }])).toBe(0)
    expect(speed([{ t: 0, y: 0 }, { t: 50, y: 50 }])).toBeCloseTo(1000)
    expect(speed([{ t: 0, y: 0 }])).toBe(0)
  })
  it('goes on at the speed of the finger, then comes to rest without overshooting', () => {
    expect(settle(200, 600, 0, 0)).toEqual({ y: 200, v: expect.closeTo(600) }); expect(settle(200, 600, 0, 0.001).y).toBeGreaterThan(200)
    let low = Infinity; for (let t = 0; t < 1; t += 0.01) low = Math.min(low, settle(200, 0, 0, t).y)
    expect(low).toBeGreaterThanOrEqual(0)
    expect(settle(200, 0, 0, 0.35).y).toBeLessThan(2)
  })
})
