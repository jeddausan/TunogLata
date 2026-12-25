import { describe, expect, it } from 'vitest'
import { accent, contrast } from '../src/lib/accent'
import { clean } from '../src/lib/store'

describe('accent color', () => {
  it('stays readable at every hue', () => {
    for (let h = 0; h < 360; h++) {
      const { main, soft } = accent(h)
      for (const back of ['#14080a', '#0c101b']) expect(contrast(main, back), `${h} ${main}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(soft, '#2a2a36'), `${h} ${soft}`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('is saved, and orange unless a good hue was chosen', () => {
    expect(clean({}).accent).toBeNull()
    expect(clean({ accent: 200 }).accent).toBe(200)
    expect(clean({ accent: 'red' }).accent).toBeNull()
  })
})
