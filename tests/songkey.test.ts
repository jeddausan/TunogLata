import { afterEach, describe, expect, it, vi } from 'vitest'
import { chordName, fits, likelyChords, sameNotes } from '../src/lib/harmony'
import { findSongs, fromGetSong, lookups, readKey, readSong, songUrl } from '../src/lib/songkey'

const song = (o: object = {}) => ({ id: 'o2r0L', title: 'Master of Puppets', uri: 'https://getsongbpm.com/song/master-of-puppets/o2r0L', tempo: '220', time_sig: '4/4', key_of: 'Em', artist: { name: 'Metallica' }, ...o })
const names = (root: number, minor: boolean) => likelyChords({ root, minor }).map(c => chordName(c, { root, minor }))

describe('reading a key', () => {
  it('reads major, minor, sharps and flats', () => {
    expect(readKey('Em')).toEqual({ root: 4, minor: true }); expect(readKey('C')).toEqual({ root: 0, minor: false })
    expect(readKey('F♯m')).toEqual({ root: 6, minor: true }); expect(readKey('B♭')).toEqual({ root: 10, minor: false }); expect(readKey('Db')).toEqual({ root: 1, minor: false }); expect(readKey('C#m')).toEqual({ root: 1, minor: true })
    expect(readKey('Cb')).toEqual({ root: 11, minor: false })
  })
  it('gives nothing for text that is not a key', () => { for (const s of ['', null, undefined, 'H', '2m', 'Emaj7', {}, 5]) expect(readKey(s)).toBeNull() })
})

describe('reading songs from GetSongBPM', () => {
  it('reads tempo sent as text', () => expect(fromGetSong({ search: [song()] })).toEqual([{ id: 'o2r0L', title: 'Master of Puppets', artist: 'Metallica', key: { root: 4, minor: true }, bpm: 220, page: 'https://getsongbpm.com/song/master-of-puppets/o2r0L' }]))
  it('gives an empty list when nothing matches', () => { for (const x of [{ search: { error: 'no result' } }, {}, null, { search: [null, {}] }]) expect(fromGetSong(x)).toEqual([]) })
  it('leaves out songs with neither key nor tempo', () => expect(fromGetSong({ search: [song({ tempo: null, key_of: '' }), song({ tempo: '0' })] })).toHaveLength(1))
  it('drops a tempo no song has', () => { for (const tempo of ['0', '9999', 'fast', null]) expect(fromGetSong({ search: [song({ tempo })] })[0].bpm).toBeNull() })
  it('links only to the service itself', () => { for (const uri of ['javascript:alert(1)', 'https://evil.example/x', 'https://getsongbpm.com.evil.example/x', null]) expect(fromGetSong({ search: [song({ uri })] })[0].page).toBe('https://getsongbpm.com') })
  it('passes a song to another screen and back', () => { const s = fromGetSong({ search: [song()] })[0]; expect(readSong(JSON.stringify(s))).toEqual(s); for (const x of ['', 'abc', '{}', 'null', '[]']) expect(readSong(x)).toBeNull() })
})

describe('asking for a song', () => {
  it('tries the title first, then an artist at either end', () => {
    expect(lookups('creep')).toEqual([{ type: 'song', lookup: 'creep' }])
    expect(lookups('creep radiohead')).toEqual([{ type: 'song', lookup: 'creep radiohead' }, { type: 'both', lookup: 'song:creep artist:radiohead' }, { type: 'both', lookup: 'song:radiohead artist:creep' }])
    expect(lookups('ang huling el bimbo eraserheads').length).toBeLessThanOrEqual(4)
  })
  it('uses a dash or the word by to split them', () => {
    expect(lookups('Radiohead - Creep')).toEqual([{ type: 'both', lookup: 'song:Creep artist:Radiohead' }, { type: 'both', lookup: 'song:Radiohead artist:Creep' }])
    expect(lookups('Stand by Me')[0]).toEqual({ type: 'song', lookup: 'Stand by Me' })
    expect(lookups('Creep by Radiohead')).toContainEqual({ type: 'both', lookup: 'song:Creep artist:Radiohead' })
  })
  it('sends the key in the address, because the service refuses it as a header from a website', () => {
    const u = new URL(songUrl({ type: 'both', lookup: 'song:Q&A artist:B/C' }, 'k y'))
    expect(u.origin + u.pathname).toBe('https://api.getsong.co/search/'); expect(u.searchParams.get('api_key')).toBe('k y'); expect(u.searchParams.get('lookup')).toBe('song:Q&A artist:B/C')
  })
})

describe('searching', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (...list: { ok: boolean; body: unknown }[]) => { const f = vi.fn(async () => { const a = list.shift()!; return { ok: a.ok, status: a.ok ? 200 : 401, json: async () => a.body } }); vi.stubGlobal('fetch', f); return f }
  const none = { ok: true, body: { search: { error: 'no result' } } }
  it('stops at the first answer with songs', async () => { const f = answer(none, { ok: true, body: { search: [song()] } }); expect(await findSongs('puppets metallica', new AbortController().signal, 'k')).toHaveLength(1); expect(f).toHaveBeenCalledTimes(2) })
  it('gives an empty list when no try finds anything', async () => { answer(none, none, none); expect(await findSongs('a b', new AbortController().signal, 'k')).toEqual([]) })
  it('fails loudly when the service refuses, instead of saying nothing was found', async () => { answer({ ok: false, body: {} }); await expect(findSongs('a', new AbortController().signal, 'k')).rejects.toThrow() })
})

describe('likely chords', () => {
  it('starts with the most used chords of the key', () => { expect(names(7, false)).toEqual(['G', 'D', 'Em', 'C', 'Am', 'Bm']); expect(names(4, true)).toEqual(['Em', 'C', 'G', 'D', 'Am', 'Bm', 'B']) })
  it('spells them to suit the key', () => expect(names(3, false)).toEqual(['E♭', 'B♭', 'Cm', 'A♭', 'Fm', 'Gm']))
  it('matches a heard chord by its root and by major or minor', () => {
    const id = (n: string) => { for (let c = 0; c < 96; c++) if (chordName(c, null) === n) return c; throw new Error(n) }
    expect(fits(id('Am7'), id('Am'))).toBe(true); expect(fits(id('G7'), id('G'))).toBe(true); expect(fits(id('G5'), id('G'))).toBe(true); expect(fits(id('Am'), id('A'))).toBe(false); expect(fits(id('C'), id('Am'))).toBe(false); expect(fits(-1, id('Am'))).toBe(false)
  })
  it('treats a key and its relative as the same notes', () => { expect(sameNotes({ root: 7, minor: false }, { root: 4, minor: true })).toBe(true); expect(sameNotes({ root: 7, minor: false }, { root: 7, minor: true })).toBe(false) })
})
