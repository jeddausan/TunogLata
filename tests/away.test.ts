import { describe, expect, it } from 'vitest'
import { inputLost } from '../src/lib/input'
import { sleepWatch } from '../src/lib/link'

describe('coming back to the app', () => {
  it('notices time asleep, and not an ordinary late timer', () => {
    let t = 0
    const slept = sleepWatch(5000, () => t)
    t = 5000; expect(slept()).toBe(0)
    t = 11000; expect(slept()).toBe(0)
    t = 56000; expect(slept()).toBe(40000)
    t = 61000; expect(slept()).toBe(0)
  })
  it('knows when the phone took the microphone', () => {
    const stream = (readyState: string, muted = false) => ({ getAudioTracks: () => [{ readyState, muted }] }) as unknown as MediaStream
    expect(inputLost(stream('live'))).toBe(false)
    expect(inputLost(stream('ended'))).toBe(true)
    expect(inputLost(stream('live', true))).toBe(true)
  })
})
