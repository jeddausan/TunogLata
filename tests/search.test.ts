import { describe, expect, it } from 'vitest'
import { fromAudius, fromYouTube, youtubeId } from '../src/lib/search'
import { clean } from '../src/lib/store'

describe('song search', () => {
  it('reads every kind of YouTube link', () => {
    const id = 'dQw4w9WgXcQ'
    for (const s of [`https://www.youtube.com/watch?v=${id}&t=5`, `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?feature=x&v=${id}`, `https://music.youtube.com/watch?v=${id}`, `https://youtube.com/shorts/${id}?x=1`, `youtu.be/${id}`, `Check this https://youtu.be/${id}`]) expect(youtubeId(s), s).toBe(id)
    for (const s of ['ang huling el bimbo', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/', 'youtube bass']) expect(youtubeId(s), s).toBeNull()
  })
  it('keeps only songs that can be played', () => {
    const t = (o: object) => ({ id: 'abc', title: 'Blue &amp; Green', duration: 196, user: { name: 'A' }, permalink: '/a/b', access: { stream: true }, ...o })
    const r = fromAudius({ data: [t({}), t({ access: { stream: false } }), t({ duration: 5 }), null] })
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ title: 'Blue & Green', secs: 196, page: 'https://audius.co/a/b' })
    expect(fromYouTube({ items: [{ id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'Don&#39;t' } }, { id: {} }] })).toHaveLength(1)
    expect(fromAudius(null)).toEqual([]); expect(fromYouTube({})).toEqual([])
  })
  it('drops broken saved searches', () => {
    expect(clean({ finds: [{ id: 'dQw4w9WgXcQ', from: 'youtube', title: 'x', art: 'javascript:1' }, { id: '../x', from: 'audius' }] }).finds).toEqual([{ id: 'dQw4w9WgXcQ', from: 'youtube', title: 'x', artist: '', art: '', secs: 0, page: '' }])
  })
})

describe('pinned tools', () => {
  it('keeps good pins once and drops the rest', () => {
    expect(clean({ pins: ['jam/groove', 'jam/groove', 5, '<x>'] }).pins).toEqual(['jam/groove'])
    expect(clean({}).pins).toEqual([])
  })
})
