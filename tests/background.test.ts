import { describe, expect, it } from 'vitest'
import { loopClicks } from '../src/lib/background'
import { DEFAULT_METRO } from '../src/lib/rhythm'
import { clean } from '../src/lib/store'

describe('metronome track', () => {
  it('holds whole bars, so it joins up when it repeats', () => {
    const { clicks, secs } = loopClicks({ ...DEFAULT_METRO, bpm: 90 })
    expect(secs).toBeGreaterThanOrEqual(150)
    expect(clicks.length % 4).toBe(0)
    expect(secs).toBeCloseTo((clicks.length * 60) / 90)
  })
  it('keeps the silent bar pattern across the join', () => {
    const { clicks } = loopClicks({ ...DEFAULT_METRO, silent: { on: true, play: 3, mute: 1 } })
    expect((clicks[clicks.length - 1].bar + 1) % 4).toBe(0)
  })
  it('lets the speed trainer reach its target', () => {
    const { clicks } = loopClicks({ ...DEFAULT_METRO, bpm: 100, trainer: { on: true, step: 10, everyBars: 2, target: 130 } })
    expect(clicks[0].bpm).toBe(100)
    expect(clicks[clicks.length - 1].bpm).toBe(130)
  })
  it('is on unless switched off', () => {
    expect(clean({}).background).toBe(true)
    expect(clean({ background: false }).background).toBe(false)
  })
})
