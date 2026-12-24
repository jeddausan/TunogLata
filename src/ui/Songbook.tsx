import { useEffect, useRef, useState } from 'react'
import { isChordLine, isTabLine, transposeSheet } from '../lib/theory'
import { newId, type Song } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, SaveAs, Seg, Sheet, Stepper, useStore } from './kit'

const SAMPLE = `[Verse]
Am            F
Type your own words here
C             G
with chords over the top

[Riff]
G|----------------|
D|----------2-----|
A|--0-3-0-3---3-0-|
E|----------------|

Or put chords in [Am]brackets [F]inside the line.`

/** Lyrics with chords picked out; tab and chord lines keep their spacing. */
export function SheetText({ text }: { text: string }) {
  return <>{text.split('\n').map((l, i) => {
    if (isTabLine(l)) return <pre key={i} className="tab">{l}</pre>
    if (isChordLine(l)) return <pre key={i} className="ch">{l}</pre>
    if (/^\s*\[[^\]]+\]\s*$/.test(l) && !isChordLine(l.replace(/[[\]]/g, ''))) return <h3 key={i}>{l.replace(/[[\]]/g, '').trim()}</h3>
    return <p key={i}>{l ? l.split(/(\[[^\]]+\])/).map((x, k) => (/^\[.*\]$/.test(x) && isChordLine(x.slice(1, -1)) ? <b key={k}>{x.slice(1, -1)}</b> : x)) : '\u00a0'}</p>
  })}</>
}

export function Songbook() {
  const { data, set } = useStore()
  const [tab, setTab] = useState<'songs' | 'sets'>('songs')
  const [edit, setEdit] = useState<Song | null>(null)
  const [stage, setStage] = useState<{ ids: string[]; at: number } | null>(null)
  const [openSet, setOpenSet] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const songs = data.songs.filter(s => (s.title + ' ' + s.artist).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.title.localeCompare(b.title))
  const list = data.setlists.find(s => s.id === openSet)
  const change = (songs: string[]) => set(d => ({ setlists: d.setlists.map(s => (s.id === openSet ? { ...s, songs } : s)) }))
  const move = (i: number, by: number) => { const s = [...list!.songs]; [s[i], s[i + by]] = [s[i + by], s[i]]; change(s) }
  const title = (id: string) => data.songs.find(s => s.id === id)?.title ?? 'Deleted song'

  return (
    <section className="page">
      <Seg label="Songbook" value={tab} options={[{ id: 'songs', name: 'Songs' }, { id: 'sets', name: 'Setlists' }]} onChange={setTab} />
      {tab === 'songs' && <>
        {data.songs.length > 4 && <input type="search" aria-label="Search songs" placeholder="Search songs" value={q} onChange={e => setQ(e.target.value)} />}
        {data.songs.length === 0 && <p className="hint">No songs yet. Add your own lyrics, chords and tabs, then open them in stage mode.</p>}
        {songs.map((s, i) => <div className={i ? 'row' : 'row new'} key={s.id}><button className="rowmain" onClick={() => setStage({ ids: [s.id], at: 0 })}><strong>{s.title}</strong><span>{[s.artist, s.bpm ? `${s.bpm} bpm` : ''].filter(Boolean).join(', ')}</span></button><button className="quiet" onClick={() => setEdit(s)}>Edit</button></div>)}
        <button className="big new" onClick={() => setEdit({ id: newId(), title: '', artist: '', bpm: 0, body: '', shift: 0 })}>Add a song</button>
      </>}
      {tab === 'sets' && !list && <>
        {data.setlists.length === 0 && <p className="hint">Make a setlist for a gig, add songs in order, then swipe through them on stage.</p>}
        {data.setlists.map((s, i) => <div className={i ? 'row' : 'row new'} key={s.id}><button className="rowmain" onClick={() => setOpenSet(s.id)}><strong>{s.name}</strong><span>{s.songs.length} {s.songs.length === 1 ? 'song' : 'songs'}</span></button><Delete what={s.name} onDelete={() => set(d => ({ setlists: d.setlists.filter(x => x.id !== s.id) }))} /></div>)}
        <SaveAs label="New setlist name" onSave={name => { const id = newId(); set(d => ({ setlists: [...d.setlists, { id, name, songs: [] }] })); setOpenSet(id) }} />
      </>}
      {tab === 'sets' && list && <>
        <button className="quiet" onClick={() => setOpenSet(null)}>Back to setlists</button>
        <h2 className="songname">{list.name}</h2>
        {list.songs.map((id, i) => <div className="row" key={i}><button className="rowmain" onClick={() => setStage({ ids: list.songs, at: i })}><strong>{i + 1}. {title(id)}</strong></button><button aria-label={`Move ${title(id)} up`} disabled={!i} onClick={() => move(i, -1)}>↑</button><button aria-label={`Move ${title(id)} down`} disabled={i === list.songs.length - 1} onClick={() => move(i, 1)}>↓</button><button aria-label={`Take ${title(id)} out`} onClick={() => change(list.songs.filter((_, k) => k !== i))}>×</button></div>)}
        {list.songs.length > 0 && <button className="big new" onClick={() => setStage({ ids: list.songs, at: 0 })}>Start stage mode</button>}
        <h2>Add songs</h2>
        {data.songs.length === 0 && <p className="hint">Your songbook is empty. Add songs there first.</p>}
        <div className="chips">{data.songs.map(s => <button key={s.id} onClick={() => change([...list.songs, s.id])}>+ {s.title}</button>)}</div>
      </>}
      {edit && <SongEditor song={edit} exists={data.songs.some(s => s.id === edit.id)} onClose={() => setEdit(null)}
        onSave={s => { set(d => ({ songs: d.songs.some(x => x.id === s.id) ? d.songs.map(x => (x.id === s.id ? s : x)) : [...d.songs, s] })); setEdit(null) }}
        onDelete={() => { set(d => ({ songs: d.songs.filter(s => s.id !== edit.id), setlists: d.setlists.map(l => ({ ...l, songs: l.songs.filter(x => x !== edit.id) })) })); setEdit(null) }} />}
      {stage && <Stage ids={stage.ids} start={stage.at} onClose={() => setStage(null)} />}
    </section>
  )
}

function SongEditor({ song, exists, onSave, onDelete, onClose }: { song: Song; exists: boolean; onSave: (s: Song) => void; onDelete: () => void; onClose: () => void }) {
  const [s, setS] = useState(song)
  const up = (c: Partial<Song>) => setS({ ...s, ...c })
  return (
    <Sheet title={exists ? 'Edit song' : 'Add a song'} onClose={onClose}>
      <label className="field"><span>Title</span><input value={s.title} maxLength={80} onChange={e => up({ title: e.target.value })} /></label>
      <label className="field"><span>Artist</span><input value={s.artist} maxLength={80} onChange={e => up({ artist: e.target.value })} /></label>
      <label className="field"><span>Tempo (optional)</span><input inputMode="numeric" value={s.bpm || ''} onChange={e => up({ bpm: Math.min(300, Number(e.target.value.replace(/\D/g, ''))) })} /></label>
      <label className="field"><span>Lyrics, chords and tab</span><textarea className="mono" rows={12} spellCheck={false} value={s.body} onChange={e => up({ body: e.target.value })} /></label>
      {!s.body && <button className="quiet" onClick={() => up({ body: SAMPLE })}>Show me an example layout</button>}
      <button className="big" disabled={!s.title.trim()} onClick={() => onSave({ ...s, title: s.title.trim() })}>Save song</button>
      {exists && <Delete what={song.title} onDelete={onDelete} />}
    </Sheet>
  )
}

function Stage({ ids, start, onClose }: { ids: string[]; start: number; onClose: () => void }) {
  const { data, set } = useStore()
  const [at, setAt] = useState(start)
  const [size, setSize] = useState(20)
  const [speed, setSpeed] = useState(3)
  const [roll, setRoll] = useState(false)
  const [tools, setTools] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const dlg = useRef<HTMLDialogElement>(null)
  const song = data.songs.find(s => s.id === ids[at])
  useWakeLock(true)
  useEffect(() => {
    dlg.current!.showModal()
    dlg.current!.requestFullscreen?.().catch(() => {})
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }
  }, [])
  useEffect(() => { box.current?.scrollTo(0, 0); setRoll(false) }, [at])
  useEffect(() => {
    if (!roll) return
    let id = 0, last = performance.now(), y = box.current!.scrollTop
    const step = (t: number) => {
      const b = box.current!
      // Follow the player's own scrolling as well.
      if (Math.abs(b.scrollTop - y) > 3) y = b.scrollTop
      y += ((t - last) / 1000) * speed * 6; last = t; b.scrollTop = y
      if (b.scrollTop + b.clientHeight >= b.scrollHeight - 1) return setRoll(false)
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [roll, speed])
  const key = (by: number) => set(d => ({ songs: d.songs.map(s => (s.id === song!.id ? { ...s, shift: (s.shift + by) % 12 } : s)) }))
  return (
    <dialog ref={dlg} className="stage" aria-label="Stage mode" onCancel={e => { e.preventDefault(); onClose() }}>
      <header><button onClick={onClose}>Close</button><strong>{song?.title ?? 'Deleted song'}</strong><button aria-expanded={tools} onClick={() => setTools(!tools)}>{tools ? 'Hide tools' : 'Tools'}</button></header>
      <div className="stagetext" ref={box} style={{ fontSize: size }}>{song ? <SheetText text={transposeSheet(song.body, song.shift)} /> : null}</div>
      {tools && song && <div className="stagetools"><Stepper label="Key, in half steps" value={song.shift} min={-11} max={11} onChange={v => key(v - song.shift)} /><Stepper label="Text size" value={size} min={12} max={44} step={2} onChange={setSize} /><Stepper label="Scroll speed" value={speed} min={1} max={15} onChange={setSpeed} /></div>}
      <footer>
        {ids.length > 1 && <button disabled={!at} onClick={() => setAt(at - 1)}>Previous</button>}
        <button className="big" onClick={() => setRoll(!roll)}>{roll ? 'Stop scrolling' : 'Auto-scroll'}</button>
        {ids.length > 1 && <button disabled={at === ids.length - 1} onClick={() => setAt(at + 1)}>Next</button>}
      </footer>
    </dialog>
  )
}
