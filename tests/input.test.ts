import { afterEach, describe, expect, it, vi } from 'vitest'
import { inputStream, listInputs, setInput } from '../src/lib/input'
import { clean } from '../src/lib/store'

const stub = (media: object) => vi.stubGlobal('navigator', { mediaDevices: media })
afterEach(() => { vi.unstubAllGlobals(); setInput('') })

describe('choosing the input', () => {
  it('asks for the chosen input, with voice processing off', async () => {
    const get = vi.fn(async (_: any) => 'stream'); stub({ getUserMedia: get })
    await inputStream()
    expect(get.mock.calls[0][0].audio).toMatchObject({ echoCancellation: false, noiseSuppression: false, autoGainControl: false })
    setInput('usb'); await inputStream()
    expect(get.mock.calls[1][0].audio.deviceId).toEqual({ exact: 'usb' })
  })
  it('falls back to the default when the chosen one is gone', async () => {
    const get = vi.fn(async (c: any) => { if (c.audio.deviceId) throw new DOMException('gone', 'OverconstrainedError'); return 'default' })
    stub({ getUserMedia: get }); setInput('usb')
    expect(await inputStream()).toBe('default')
  })
  it('does not hide a refused permission', async () => {
    stub({ getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError') } }); setInput('usb')
    await expect(inputStream()).rejects.toThrow('no')
  })
  it('lists named microphones only', async () => {
    stub({ enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'a', label: 'USB Audio' }, { kind: 'audioinput', deviceId: '', label: '' }, { kind: 'audiooutput', deviceId: 'b', label: 'Speakers' }, { kind: 'audioinput', deviceId: 'default', label: 'Default' }] })
    expect(await listInputs()).toEqual([{ id: 'a', name: 'USB Audio' }])
  })
  it('saves the choice', () => {
    expect(clean({}).input).toBe('')
    expect(clean({ input: 'abc123' }).input).toBe('abc123')
    expect(clean({ input: 7 }).input).toBe('')
  })
})
