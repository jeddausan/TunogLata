import { beforeEach, describe, expect, it, vi } from 'vitest'
import { merge } from '../src/lib/merge'
import { DEFAULTS, type AppData, type Song } from '../src/lib/store'

const KEY = 'tunoglata.v1'
const song = (id: string, title = id): Song => ({ id, title, artist: '', bpm: 0, body: '', shift: 0, key: '' })
const having = (c: Partial<AppData>): AppData => ({ ...DEFAULTS, ...c })
const ids = (d: AppData) => d.songs.map(s => s.id)

describe('putting two sets of changes together', () => {
  it('keeps songs added in both places', () => {
    const base = having({ songs: [song('a')] })
    expect(ids(merge(base, having({ songs: [song('a'), song('b')] }), having({ songs: [song('a'), song('c')] }))).sort()).toEqual(['a', 'b', 'c'])
  })
  it('does not bring back a song that was deleted here', () => {
    const base = having({ songs: [song('a'), song('b')] })
    expect(ids(merge(base, having({ songs: [song('b')] }), having({ songs: [song('a'), song('b'), song('c')] })))).toEqual(['b', 'c'])
  })
  it('keeps a song edited here even when it was deleted there', () => {
    const base = having({ songs: [song('a')] })
    expect(merge(base, having({ songs: [song('a', 'New title')] }), having({ songs: [] })).songs.map(s => s.title)).toEqual(['New title'])
  })
  it('takes an edit made there to a song untouched here', () => {
    const base = having({ songs: [song('a')] })
    expect(merge(base, having({ songs: [song('a'), song('b')] }), having({ songs: [song('a', 'Edited')] })).songs.map(s => s.title)).toEqual(['Edited', 'b'])
  })
  it('keeps practice days from both places', () => {
    expect(merge(having({ log: { '2026-01-01': 5 } }), having({ log: { '2026-01-01': 5, '2026-01-02': 9 } }), having({ log: { '2026-01-01': 8 } })).log).toEqual({ '2026-01-01': 8, '2026-01-02': 9 })
  })
  it('takes back a deletion without touching what was done since', () => {
    const before = having({ songs: [song('a'), song('b')], a4: 440 }), after = { ...before, songs: [song('b')] }
    const now = { ...after, songs: [song('b'), song('c')], a4: 442 }
    const back = merge(after, before, now)
    expect(ids(back).sort()).toEqual(['a', 'b', 'c']); expect(back.a4).toBe(442)
  })
})

/** A browser's storage, which can be made full. */
class Shelf { data = new Map<string, string>(); full = false
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) { if (this.full) throw new Error('QuotaExceededError'); this.data.set(k, v) }
  removeItem(k: string) { this.data.delete(k) } }
/** One open tab: the module keeps what it last saw, so each tab gets its own. */
const tab = async () => { vi.resetModules(); return import('../src/lib/store') }

describe('saving', () => {
  let shelf: Shelf
  const saved = (): AppData => JSON.parse(shelf.getItem(KEY)!)
  beforeEach(() => { shelf = new Shelf(); vi.stubGlobal('localStorage', shelf) })

  it('keeps a song from another tab when this one saves a setting', async () => {
    const one = await tab(), a = one.load(), two = await tab(), b = two.load()
    one.sync({ ...a, songs: [song('new')] })
    const r = two.sync({ ...b, a4: 442 })
    expect(ids(saved())).toEqual(['new']); expect(saved().a4).toBe(442); expect(ids(r.data)).toEqual(['new'])
  })
  it('writes nothing when a tab with no changes closes', async () => {
    const one = await tab(), a = one.load(), two = await tab(), b = two.load()
    one.sync({ ...a, songs: [song('new')] }); two.sync(b)
    expect(ids(saved())).toEqual(['new'])
  })
  it('leaves this tab’s own sound and tempo alone when another tab changes them', async () => {
    const one = await tab(), a = one.load(), two = await tab(), b = two.load()
    one.sync({ ...a, master: 40 })
    expect(two.sync(b).data.master).toBe(100)
    const later = two.sync({ ...b, songs: [song('x')] })
    expect(later.data.master).toBe(100); expect(saved().master).toBe(40)
  })
  it('says when nothing could be saved, and saves once there is room', async () => {
    const one = await tab(), a = one.load(), next = { ...a, songs: [song('x')] }
    shelf.full = true; expect(one.sync(next).ok).toBe(false)
    shelf.full = false; expect(one.sync(next).ok).toBe(true); expect(ids(saved())).toEqual(['x'])
  })
  it('brings back the last good copy when the saved data is damaged', async () => {
    const one = await tab(); one.sync({ ...one.load(), songs: [song('mine')] })
    ;(await tab()).load() // the next opening keeps a copy
    shelf.setItem(KEY, '{"songs":[{"ti')
    const again = await tab(), d = again.load()
    expect(ids(d)).toEqual(['mine']); expect(again.damage()).toEqual({ copy: true, text: '{"songs":[{"ti' })
    again.sync(d); expect(ids(saved())).toEqual(['mine'])
  })
  it('keeps the damaged data when there is no copy', async () => {
    shelf.setItem(KEY, 'broken'); const one = await tab()
    expect(one.load().songs).toEqual([]); expect(one.damage()).toEqual({ copy: false, text: 'broken' })
    one.sync({ ...one.load(), a4: 441 })
    expect([...shelf.data.values()]).toContain('broken')
  })
  it('gives up the spare copy when the real data needs the room', async () => {
    const one = await tab(); one.sync({ ...one.load(), songs: [song('a')] })
    const two = await tab(), d = two.load(), room = [...shelf.data.values()].join('').length + 20
    const put = shelf.setItem.bind(shelf)
    shelf.setItem = (k, v) => { const rest = [...shelf.data].filter(([x]) => x !== k).reduce((n, [, x]) => n + x.length, 0); if (rest + v.length > room) throw new Error('QuotaExceededError'); put(k, v) }
    expect(two.sync({ ...d, songs: [song('a'), { ...song('b'), body: 'x'.repeat(300) }] }).ok).toBe(true)
    expect(ids(saved())).toEqual(['a', 'b'])
  })
})
