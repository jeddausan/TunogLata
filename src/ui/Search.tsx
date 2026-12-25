import { useEffect, useRef, useState } from 'react'
import { canSearchYouTube, chordResults, popularAudius, searchAudius, searchYouTube, youtubeId, youtubeResults, type Find } from '../lib/search'
import { Delete, clock, useStore } from './kit'

type Result = Find[] | 'busy' | 'failed'

export function SongRow({ f, on, onOpen }: { f: Find; on: boolean; onOpen: (f: Find) => void }) {
  const [bad, setBad] = useState(false)
  return (
    <button className="rowmain songrow" aria-pressed={on} onClick={() => onOpen(f)}>
      {f.art && !bad ? <img onError={() => setBad(true)} src={f.art} alt="" width={40} height={40} loading="lazy" /> : <i />}
      <span><strong>{f.title}</strong><small>{[f.artist, f.secs ? clock(f.secs) : '', f.from === 'youtube' ? 'YouTube' : 'Audius'].filter(Boolean).join(', ')}</small></span>
    </button>
  )
}

/** One box for both places. A pasted YouTube link opens right away. */
export function Search({ open, onOpen, fresh }: { open: Find | null; onOpen: (f: Find) => void; /** No saved songs of their own. */ fresh: boolean }) {
  const { data, set } = useStore()
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const [tube, setTube] = useState<Result>([])
  const [free, setFree] = useState<Result>([])
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  const [popular, setPopular] = useState<Find[]>([])
  const empty = fresh && !open && !asked && data.finds.length === 0
  useEffect(() => {
    if (!empty || popular.length) return
    const c = new AbortController()
    popularAudius(c.signal).then(setPopular, () => {}) // only a suggestion, so no error when offline
    return () => c.abort()
  }, [empty, popular.length])

  const link = (id: string) => { (document.activeElement as HTMLElement | null)?.blur(); setQ(''); setAsked(''); onOpen(data.finds.find(f => f.id === id) ?? { id, from: 'youtube', title: 'YouTube video', artist: '', art: '', secs: 0, page: '' }) }
  const type = (s: string) => { const id = youtubeId(s); if (id) link(id); else setQ(s) }
  const go = () => {
    const what = q.trim()
    if (!what) return
    job.current?.abort()
    const c = (job.current = new AbortController()), limit = setTimeout(() => c.abort(), 15000)
    setAsked(what); setFree('busy'); setTube(canSearchYouTube ? 'busy' : [])
    const put = (show: (r: Result) => void) => ({ ok: (r: Find[]) => { if (job.current === c) show(r) }, no: () => { if (job.current === c) show('failed') } })
    const a = put(setFree), y = put(setTube)
    void Promise.all([searchAudius(what, c.signal).then(a.ok, a.no), canSearchYouTube && searchYouTube(what, c.signal).then(y.ok, y.no)]).then(() => clearTimeout(limit))
  }
  const pick = (f: Find) => { setAsked(''); setQ(''); onOpen(f) }
  const rows = (r: Result, none: string, failed: string) =>
    r === 'busy' ? <p className="hint" role="status">Searching…</p> : r === 'failed' ? <p className="error" role="alert">{failed}</p>
      : r.length === 0 ? <p className="hint">{none}</p> : <div className="songrows">{r.map(f => <SongRow key={f.id} f={f} on={f.id === open?.id} onOpen={pick} />)}</div>

  return (
    <>
      <form className="searchbar" role="search" onSubmit={e => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); go() }}>
        <input type="search" enterKeyHint="search" aria-label="Search for a song or paste a YouTube link" placeholder="Song, artist or YouTube link" value={q} onChange={e => type(e.target.value)} />
        <button className="alt">Search</button>
      </form>
      {asked && <>
        <a className="btn big" href={chordResults(asked)} target="_blank" rel="noopener">Find chords for “{asked.length > 20 ? `${asked.slice(0, 20)}…` : asked}” on the web</a>
        <p className="hint">Or pick a song under Audius below, and KLÉVO works out its chords itself.</p>
        <h2>YouTube</h2>
        {canSearchYouTube && rows(tube, 'No videos found.', 'YouTube search isn’t available right now. You can search on YouTube itself instead.')}
        {(!canSearchYouTube || tube === 'failed') && <>
          <a className="btn big" href={youtubeResults(asked)} target="_blank" rel="noopener">Look for “{asked.length > 24 ? `${asked.slice(0, 24)}…` : asked}” on YouTube</a>
          <p className="hint">On the video, tap Share, then Copy link. Come back and paste it in the box above.</p>
        </>}
        <h2>Free songs on Audius</h2>
        {rows(free, 'Nothing found. Audius has independent artists, so most famous songs are only on YouTube.', 'Can’t reach Audius. Check your internet connection and search again.')}
      </>}
      {empty && popular.length > 0 && <>
        <h2>Popular on Audius</h2>
        <div className="songrows">{popular.map(f => <SongRow key={f.id} f={f} on={false} onOpen={pick} />)}</div>
      </>}
      {!asked && !open && data.finds.length > 0 && <>
        <h2>Recent songs</h2>
        {data.finds.map(f => <div className="row" key={f.from + f.id}><SongRow f={f} on={false} onOpen={pick} /><Delete what={f.title} label="Remove" onDelete={() => set(d => ({ finds: d.finds.filter(x => x.id !== f.id) }))} /></div>)}
      </>}
    </>
  )
}
