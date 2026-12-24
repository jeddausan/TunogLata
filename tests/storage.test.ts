import { afterEach, describe, expect, it, vi } from 'vitest'
import { protect, sizeText, storageInfo, worthKeeping } from '../src/lib/storage'

const fake = (storage: object | undefined) => vi.stubGlobal('navigator', storage ? { storage } : {})
afterEach(() => vi.unstubAllGlobals())

describe('protecting saved data', () => {
  it('asks only when not already protected', async () => {
    const persist = vi.fn(async () => true)
    fake({ persisted: async () => false, persist }); await protect()
    expect(persist).toHaveBeenCalledOnce()
    persist.mockClear(); fake({ persisted: async () => true, persist }); await protect()
    expect(persist).not.toHaveBeenCalled()
  })
  it('stays quiet when the browser cannot do it', async () => {
    fake(undefined)
    await expect(protect()).resolves.toBeUndefined()
    expect(await storageInfo()).toBeNull()
    fake({ persisted: async () => { throw new Error('blocked') }, persist: async () => true, estimate: async () => ({}) })
    await expect(protect()).resolves.toBeUndefined()
    expect(await storageInfo()).toBeNull()
  })
  it('reports space used and protection', async () => {
    fake({ persisted: async () => true, persist: async () => true, estimate: async () => ({ usage: 2_500_000 }) })
    expect(await storageInfo()).toEqual({ used: 2_500_000, kept: true })
  })
  it('ignores an empty multitrack project', () => {
    expect(worthKeeping({ id: 'p', tracks: [] })).toBe(false)
    expect(worthKeeping({ id: 'p', tracks: [{}] })).toBe(true)
    expect(worthKeeping({ id: 't', blob: {} })).toBe(true)
  })
  it('writes sizes in MB and GB', () => {
    expect(sizeText(0)).toBe('0 MB')
    expect(sizeText(40_000)).toBe('under 1 MB')
    expect(sizeText(2_500_000)).toBe('3 MB')
    expect(sizeText(1_500_000_000)).toBe('1.5 GB')
  })
})
