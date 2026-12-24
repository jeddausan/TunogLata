import { describe, expect, it } from 'vitest'
import { loud, wav } from '../src/lib/shift'
import { LIMIT_SECS, MAX_PARTS, PART } from '../src/lib/mixer'

describe('recording quality', () => {
  it('saves recordings as 24-bit', async () => {
    const v = new DataView(await wav([new Float32Array([0, 0.5, -1])], 48000, 24).arrayBuffer())
    expect([v.getUint16(34, true), v.getUint32(40, true), v.byteLength]).toEqual([24, 9, 53])
    const at = (i: number) => (v.getUint8(44 + i * 3) | (v.getUint8(45 + i * 3) << 8) | (v.getInt8(46 + i * 3) << 16)) / 8388607
    expect(at(1)).toBeCloseTo(0.5, 5); expect(at(2)).toBeCloseTo(-1, 5)
  })
  it('raises a quiet take without clipping, noise or silence', () => {
    const peak = (x: number) => Math.max(...[...loud(new Float32Array([x, -x / 2]))].map(Math.abs))
    expect(peak(0.3)).toBeCloseTo(0.89)
    expect(peak(0.02)).toBeCloseTo(0.16)
    expect(peak(0.001)).toBeCloseTo(0.001)
    expect(peak(1.4)).toBeCloseTo(0.89)
  })
  it('can send a full-length take between devices', () => { expect(MAX_PARTS * PART).toBeGreaterThan(LIMIT_SECS * 96000 * 3) })
})
