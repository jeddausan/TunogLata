import { describe, expect, it } from 'vitest'
import { plan, slideFrom } from '../src/lib/glide'

describe('a list that changes', () => {
  const at = (o: Record<string, [number, number]>) => new Map(Object.entries(o).map(([k, [x, y]]) => [k, { x, y }]))
  it('names what went, what came, and how far the rest has to move back to where it was', () => {
    expect(plan(at({ a: [0, 0], b: [0, 60], c: [0, 120] }), at({ a: [0, 0], c: [0, 60] }))).toEqual({ gone: ['b'], came: [], moved: [{ node: 'c', x: 0, y: 60 }] })
    expect(plan(at({ a: [0, 0], c: [0, 60] }), at({ a: [0, 0], b: [0, 60], c: [0, 120] }))).toEqual({ gone: [], came: ['b'], moved: [{ node: 'c', x: 0, y: -60 }] })
  })
  it('follows items to another column, and leaves what moved less than a pixel', () => {
    expect(plan(at({ a: [0, 0], b: [300, 0] }), at({ b: [0, 0] })).moved).toEqual([{ node: 'b', x: 300, y: 0 }])
    expect(plan(at({ a: [0, 0] }), at({ a: [0.4, 0] })).moved).toEqual([])
  })
})
describe('the highlight of a row of tabs', () => {
  it('starts on the tab it leaves, at that size', () => { expect(slideFrom({ x: 0, y: 0, w: 120 }, { x: 128, y: 0, w: 80 })).toEqual({ x: -128, y: 0, k: 1.5 }) })
})
