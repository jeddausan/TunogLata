import { useBand } from './Band'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { T, keyName, rankKeys, type Key } from '../lib/harmony'
import { isChordLine, isTabLine, parseChord, transposeSheet } from '../lib/theory'
import { beatName } from '../lib/rhythm'
import { newId, type Song } from '../lib/store'
import { same } from '../lib/merge'
import { useWakeLock } from '../lib/wake'
import { Delete, Icon, PLAY, SaveAs, Seg, Sheet, Slider, Stepper, clock, useFrame, useStore } from './kit'
import type { MetroControl } from './Metronome'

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

/** A line such as "[Am]Type your [F]words", with each chord drawn above the word that follows it. */
function ChordsOver({ line }: { line: string }) {
  const out: ReactNode[] = []
  let chord = ''
  line.split(/(\[[^\]]+\])/).forEach((x, k) => {
    const name = /^\[.*\]$/.test(x) ? x.slice(1, -1) : ''
    if (name && isChordLine(name)) { if (chord) out.push(<span className="over" key={k}><b>{chord}</b>{'\u00a0'}</span>); chord = name; return }
    if (!chord) { out.push(x); return }
    const word = /^\S*/.exec(x)![0]
    if (!x) return
    out.push(<span className="over" key={k}><b>{chord}</b>{word || '\u00a0'}</span>, x.slice(word.length || 1)); chord = ''
  })
  if (chord) out.push(<span className="over" key="end"><b>{chord}</b>{'\u00a0'}</span>)
  return <>{out}</>
}

/** Lyrics with chords picked out; tab and chord lines keep their spacing. */
export function SheetText({ text }: { text: string }) {
  return <>{text.split('\n').map((l, i) => {
    if (isTabLine(l)) return <pre key={i} className="tab">{l}</pre>
    if (isChordLine(l)) return <pre key={i} className="ch">{l}</pre>
    if (/^\s*\[[^\]]+\]\s*$/.test(l) && !isChordLine(l.replace(/[[\]]/g, ''))) return <h3 key={i}>{l.replace(/[[\]]/g, '').trim()}</h3>
    return <p key={i}>{l ? <ChordsOver line={l} /> : '\u00a0'}</p>
  })}</>
}

/** Blinks at the song's tempo, or with the metronome when that runs at the same one. */
function TempoLight({ bpm, metro }: { bpm: number; metro: MetroControl }) {
  const [start] = useState(() => performance.now()), now = () => beatName(metro.playing ? metro.now() : null, bpm, performance.now() - start)
  const [beat, setBeat] = useState(now)
  useFrame(true, () => setBeat(now()))
  return <i key={beat} />
}

export function Songbook({ metro }: { metro: MetroControl }) {
  const { data, set, open } = useStore()
  const [tab, setTab] = useState<'songs' | 'sets'>('songs')
  const [edit, setEdit] = useState<Song | null>(null)
  const [stage, setStage] = useState<{ ids: string[]; at: number } | null>(() => (data.songs.some(s => s.id === open) ? { ids: [open], at: 0 } : null))
  const [openSet, setOpenSet] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const songs = data.songs.filter(s => (s.title + ' ' + s.artist).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.title.localeCompare(b.title))
  const list = data.setlists.find(s => s.id === openSet)
  const change = (songs: string[]) => set(d => ({ setlists: d.setlists.map(s => (s.id === openSet ? { ...s, songs } : s)) }))
  const move = (i: number, by: number) => { const s = [...list!.songs]; [s[i], s[i + by]] = [s[i + by], s[i]]; change(s) }
  const title = (id: string) => data.songs.find(s => s.id === id)?.title ?? 'Deleted song'

  return (
    <section className={tab === 'songs' || !list ? 'page pairs' : 'page'}>
      <Seg label="Songbook" value={tab} options={[{ id: 'songs', name: 'Songs' }, { id: 'sets', name: 'Setlists' }]} onChange={setTab} />
      {tab === 'songs' && <>
        {data.songs.length > 4 && <input type="search" aria-label="Search songs" placeholder="Search songs" value={q} onChange={e => setQ(e.target.value)} />}
        {data.songs.length === 0 && <p className="hint">No songs yet. Add your own lyrics, chords and tabs, then open them in stage mode.</p>}
        {songs.map((s, i) => <div className={i ? 'row' : 'row new'} key={s.id}><button className="rowmain" onClick={() => setStage({ ids: [s.id], at: 0 })}><strong>{s.title}</strong><span>{[s.artist, s.bpm ? `${s.bpm} bpm` : ''].filter(Boolean).join(', ')}</span></button><button className="quiet" onClick={() => setEdit(s)}>Edit</button></div>)}
        <button className="big new" onClick={() => setEdit({ id: newId(), title: '', artist: '', bpm: 0, body: '', shift: 0, key: '' })}>Add a song</button>
      </>}
      {tab === 'sets' && !list && <>
        {data.setlists.length === 0 && <p className="hint">Make a setlist for a gig, add songs in order, then go through them on stage with Next.</p>}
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
      {stage && <Stage metro={metro} ids={stage.ids} start={stage.at} set={tab === 'sets' ? list?.name : undefined} onClose={() => setStage(null)} />}
    </section>
  )
}

function SongEditor({ song, exists, onSave, onDelete, onClose }: { song: Song; exists: boolean; onSave: (s: Song) => void; onDelete: () => void; onClose: () => void }) {
  const [s, setS] = useState(song)
  const up = (c: Partial<Song>) => setS({ ...s, ...c })
  return (
    <Sheet title={exists ? 'Edit song' : 'Add a song'} dirty={!same(s, song)} onClose={onClose}>
      <label className="field"><span>Title</span><input value={s.title} maxLength={80} onChange={e => up({ title: e.target.value })} /></label>
      <label className="field"><span>Artist</span><input value={s.artist} maxLength={80} onChange={e => up({ artist: e.target.value })} /></label>
      <label className="field"><span>Key (optional, worked out from the chords if empty)</span><input value={s.key} maxLength={20} placeholder="A minor" onChange={e => up({ key: e.target.value })} /></label>
      <label className="field"><span>Tempo (optional)</span><input inputMode="numeric" value={s.bpm || ''} onChange={e => up({ bpm: Math.min(300, Number(e.target.value.replace(/\D/g, ''))) })} /></label>
      <label className="field"><span>Lyrics, chords and tab</span><textarea className="mono" rows={12} spellCheck={false} value={s.body} onChange={e => up({ body: e.target.value })} /></label>
      {!s.body && <button className="quiet" onClick={() => up({ body: SAMPLE })}>Show me an example layout</button>}
      <button className="big" disabled={!s.title.trim()} onClick={() => onSave({ ...s, title: s.title.trim() })}>Save song</button>
      {exists && <Delete what={song.title} onDelete={onDelete} />}
    </Sheet>
  )
}

/** The key written on the song, or a guess from its chords; moved along with the transpose setting. */
function songKey(s: Song): string {
  const moved = (k: Key) => keyName({ ...k, root: (k.root + s.shift + 24) % 12 })
  const named = /^([A-G][#b♯♭]?)\s*(m|min|minor|maj|major)?$/i.exec(s.key.trim())
  if (named) { const c = parseChord(named[1][0].toUpperCase() + named[1].slice(1)); if (c) return moved({ root: c.root, minor: /^m(in|inor)?$/i.test(named[2] ?? '') }) }
  if (s.key.trim()) return s.key
  const names = s.body.split('\n').flatMap(l => (isChordLine(l) ? l.trim().split(/\s+/) : [...l.matchAll(/\[([^\]]+)\]/g)].map(m => m[1])))
  const total = new Float64Array(12), time = new Map<number, number>()
  for (const n of names) { const c = parseChord(n); if (!c) continue; c.notes.forEach(x => { total[x]++ }); total[c.root]++; const k = c.root * T + (c.notes.includes((c.root + 3) % 12) ? 1 : 0); time.set(k, (time.get(k) ?? 0) + 1) }
  return time.size ? moved(rankKeys(total, time)[0]) : '–'
}

function Stage({ metro, ids, start, set: setName, onClose }: { metro: MetroControl; ids: string[]; start: number; set?: string; onClose: () => void }) {
  const { data, set } = useStore()
  const [at, setAt] = useState(start)
  const [size, setSize] = useState(20)
  const [speed, setSpeed] = useState(1)
  const [roll, setRoll] = useState(false)
  const [tools, setTools] = useState(false)
  const [time, setTime] = useState([0, 0])
  const box = useRef<HTMLDivElement>(null)
  const dlg = useRef<HTMLDialogElement>(null)
  const song = data.songs.find(s => s.id === ids[at])
  const pace = speed * 18
  // Devices following along see the song that is open here.
  const band = useBand()
  useEffect(() => { band.showSong(song ?? null) }, [band.role, band.count, song?.id, song?.shift, song?.body])
  useEffect(() => () => band.showSong(null), [band.role])
  useWakeLock(true)
  useEffect(() => {
    dlg.current!.showModal()
    dlg.current!.requestFullscreen?.().catch(() => {})
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }
  }, [])
  /** Lights up the line at reading height and works out the time left at this speed. */
  const mark = () => {
    const b = box.current
    if (!b) return
    const lines = [...b.children] as HTMLElement[], room = b.scrollHeight - b.clientHeight
    const y = b.scrollTop + 24 + (room > 0 ? b.scrollTop / room : 0) * (b.clientHeight - 80)
    const here = lines.filter(l => l.tagName === 'P' && l.textContent!.trim() && l.offsetTop - b.offsetTop <= y).pop()
    lines.forEach(l => l.classList.toggle('here', l === here))
    setTime([b.scrollTop / pace, Math.max(0, room) / pace])
  }
  useEffect(() => { box.current?.scrollTo(0, 0); setRoll(false) }, [at])
  useEffect(mark, [at, size, speed, tools, song])
  useEffect(() => {
    if (!roll) return
    let id = 0, last = performance.now(), y = box.current!.scrollTop
    const step = (t: number) => {
      const b = box.current!
      // Follow the player's own scrolling as well.
      if (Math.abs(b.scrollTop - y) > 3) y = b.scrollTop
      y += ((t - last) / 1000) * pace; last = t; b.scrollTop = y
      if (b.scrollTop + b.clientHeight >= b.scrollHeight - 1) return setRoll(false)
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [roll, pace])
  const key = (v: number) => set(d => ({ songs: d.songs.map(s => (s.id === song!.id ? { ...s, shift: v % 12 } : s)) }))
  return (
    <dialog ref={dlg} className="stage" aria-label="Stage mode" onCancel={e => { e.preventDefault(); onClose() }}>
      <header>
        <div className="between"><div><small>{setName ? <>Setlist: <b>{setName}</b></> : 'Songbook'}</small><strong>{ids.length > 1 ? `Song ${at + 1} of ${ids.length}: ` : ''}{song?.title ?? 'Deleted song'}</strong></div>
          <div className="btns"><button className="round" aria-label="Tools" aria-expanded={tools} onClick={() => setTools(!tools)}><Icon d="M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5" /></button><button className="round" aria-label="Close" onClick={onClose}>✕</button></div></div>
        <div className="facts"><div><small>Current Tempo</small><b>{song?.bpm ? <>{song.bpm} BPM <TempoLight bpm={song.bpm} metro={metro} /></> : '–'}</b></div><div><small>Key</small><b>{song ? songKey(song) : '–'}</b></div></div>
      </header>
      {tools && song && <div className="stagetools"><Stepper label="Key, in half steps" value={song.shift} min={-11} max={11} onChange={key} /><Stepper label="Text size" value={size} min={12} max={44} step={2} onChange={setSize} /></div>}
      <div className="stagetext" ref={box} style={{ fontSize: size }} onScroll={mark}>{song ? <SheetText text={transposeSheet(song.body, song.shift)} /> : null}</div>
      <footer>
        <div className="between"><div className="grow"><Slider label="Auto-scroll speed" unit="x" value={speed} min={0.4} max={4} step={0.2} onChange={v => setSpeed(Math.round(v * 10) / 10)} /></div><button className={roll ? 'play live' : 'play'} aria-label={roll ? 'Stop scrolling' : 'Auto-scroll'} onClick={() => setRoll(!roll)}><Icon d={roll ? 'M8 6v12M16 6v12' : PLAY} /></button></div>
        <div className="between"><button disabled={!at} onClick={() => setAt(at - 1)}>‹ Prev</button><small><b>{clock(time[0])}</b> / {clock(time[1])}</small><button disabled={at >= ids.length - 1} onClick={() => setAt(at + 1)}>Next ›</button></div>
      </footer>
    </dialog>
  )
}
