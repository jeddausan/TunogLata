import { describe, expect, it } from 'vitest'
import { feedbackGuard } from '../src/lib/feedback'

describe('feedback guard', () => {
  it('trips only when the sound stays near full level', () => {
    const howl = feedbackGuard()
    expect(Array.from({ length: 12 }, () => howl(-1))).toEqual([...Array(11).fill(false), true])
    const playing = feedbackGuard()
    expect(Array.from({ length: 60 }, (_, i) => playing(i % 8 === 7 ? -20 : -1)).some(Boolean)).toBe(false)
  })
})
