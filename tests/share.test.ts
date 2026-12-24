import { afterEach, describe, expect, it, vi } from 'vitest'
import { borrowInput } from '../src/lib/input'

afterEach(() => vi.unstubAllGlobals())
const phone = () => {
  const stopped: number[] = []
  const get = vi.fn(async () => { const n = get.mock.calls.length, track = { readyState: 'live', stop: () => { track.readyState = 'ended'; stopped.push(n) } }; return { getTracks: () => [track], getAudioTracks: () => [track] } })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: get } })
  return { get, stopped }
}

describe('sharing the microphone', () => {
  it('opens it once while several things listen, and stops it after the last', async () => {
    const { get, stopped } = phone()
    const [take, monitor] = await Promise.all([borrowInput(), borrowInput()])
    expect(get).toHaveBeenCalledTimes(1)
    expect(monitor.giveBack()).toBe(false)
    expect(monitor.giveBack()).toBe(false) // giving back twice counts once
    expect(stopped).toEqual([])
    expect(take.giveBack()).toBe(true)
    expect(stopped).toEqual([1])
  })
  it('opens it again after the phone has taken it away', async () => {
    const { get } = phone()
    const first = await borrowInput()
    first.stream.getTracks()[0].stop()
    const second = await borrowInput()
    expect(get).toHaveBeenCalledTimes(2)
    first.giveBack(); second.giveBack()
  })
})
