import { useCallback, useEffect, useRef, useState } from 'react'
import { load, save, type AppData } from './lib/store'
import { release, startMetronome, takeOver, type Metronome as Engine } from './lib/audio'
import { dayKey } from './lib/practice'
import { useWakeLock } from './lib/wake'
import { Seg, StoreContext, type Store } from './ui/kit'
import { Tuner } from './ui/Tuner'
import { Metronome } from './ui/Metronome'
import { Detector } from './ui/Detector'
import { BassTab } from './ui/BassTab'
import { Fretboard } from './ui/Fretboard'
import { Groove } from './ui/Groove'
import { Backing } from './ui/Backing'
import { PlayAlong } from './ui/PlayAlong'
import { Songbook } from './ui/Songbook'
import { Recorder } from './ui/Recorder'
import { Exercises, Games, Today } from './ui/Practice'
import { Settings } from './ui/Settings'

const NAV: { id: string; name: string; icon: string; subs?: { id: string; name: string }[] }[] = [
  { id: 'tuner', name: 'Tuner', icon: 'M8 3v7a4 4 0 0 0 8 0V3M12 14v7' },
  { id: 'metronome', name: 'Metronome', icon: 'M9 3h6l4 18H5L9 3zM12 15l6-9M6.5 15h11' },
  { id: 'chords', name: 'Detect', icon: 'M5 4v16M12 4v16M19 4v16M3 4h18M3 12h18M3 20h18', subs: [{ id: 'live', name: 'Key and chords' }, { id: 'tab', name: 'Bassline to tab' }] },
  { id: 'jam', name: 'Jam', icon: 'M4 9c0-2 3.600-3.500 8-3.500S20 7 20 9s-3.600 3.500-8 3.500S4 11 4 9zM4 9v7c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500V9', subs: [{ id: 'fretboard', name: 'Fretboard' }, { id: 'groove', name: 'Groove' }, { id: 'backing', name: 'Backing' }] },
  { id: 'songs', name: 'Songs', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', subs: [{ id: 'play', name: 'Play along' }, { id: 'book', name: 'Songbook' }, { id: 'record', name: 'Recorder' }] },
  { id: 'practice', name: 'Practice', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3', subs: [{ id: 'today', name: 'Today' }, { id: 'exercises', name: 'Exercises' }, { id: 'games', name: 'Games' }] },
]

export function App() {
  const [data, setData] = useState<AppData>(load)
  const ref = useRef(data)
  const set = useCallback<Store['set']>(c => { ref.current = { ...ref.current, ...(typeof c === 'function' ? c(ref.current) : c) }; setData(ref.current) }, [])
  useEffect(() => { const t = setTimeout(() => save(data), 200); return () => clearTimeout(t) }, [data])
  useEffect(() => { const now = () => save(ref.current); addEventListener('pagehide', now); return () => removeEventListener('pagehide', now) }, [])

  const [page, setPage] = useState(() => { try { const p = localStorage.getItem('tunoglata.page'); return NAV.some(n => n.id === p) ? p! : 'tuner' } catch { return 'tuner' } })
  const [subs, setSubs] = useState<Record<string, string>>({ chords: 'live', jam: 'fretboard', songs: 'play', practice: 'today' })
  const go = useCallback((p: string) => { const [a, b] = p.split('/'); setPage(a); try { localStorage.setItem('tunoglata.page', a) } catch { /* fine without */ } if (b) setSubs(s => ({ ...s, [a]: b })); scrollTo(0, 0) }, [])
  const [settings, setSettings] = useState(false)
  const [msg, setMsg] = useState('')
  const say = useCallback((m: string) => setMsg(m), [])
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(''), 2800); return () => clearTimeout(t) } }, [msg])

  // The metronome lives here so it keeps time while you look at other tools.
  const engine = useRef<Engine | null>(null)
  const from = useRef(0)
  const [ticking, setTicking] = useState(false)
  const stop = useRef(() => {
    if (!engine.current) return
    engine.current.stop(); engine.current = null; setTicking(false)
    if (ref.current.metro.trainer.on && from.current) set(d => ({ metro: { ...d.metro, bpm: from.current } }))
  }).current
  const toggle = () => {
    if (engine.current) { stop(); release(stop); return }
    takeOver(stop)
    from.current = ref.current.metro.bpm
    engine.current = startMetronome(() => ref.current.metro, bpm => set(d => ({ metro: { ...d.metro, bpm } })))
    setTicking(true)
  }
  useWakeLock(ticking)

  // Practice timer: real elapsed time, saved to the day it started.
  const begun = useRef(0)
  const [timing, setTiming] = useState(false)
  const [secs, setSecs] = useState(0)
  const logTime = useCallback(() => {
    if (!begun.current) return
    const day = dayKey(new Date(begun.current)), min = (Date.now() - begun.current) / 60000
    begun.current = 0
    if (min > 0.1) set(d => ({ log: { ...d.log, [day]: (d.log[day] ?? 0) + min } }))
  }, [set])
  useEffect(() => {
    if (!timing) return
    const id = setInterval(() => setSecs((Date.now() - begun.current) / 1000), 500)
    const leave = () => { logTime(); save(ref.current); begun.current = Date.now(); setSecs(0) }
    addEventListener('pagehide', leave)
    return () => { clearInterval(id); removeEventListener('pagehide', leave) }
  }, [timing, logTime])
  const timer = { on: timing, secs, toggle: () => { if (timing) logTime(); else begun.current = Date.now(); setSecs(0); setTiming(!timing) } }

  const [install, setInstall] = useState<any>(null)
  useEffect(() => { const f = (e: Event) => { e.preventDefault(); setInstall(e) }; const done = () => setInstall(null); addEventListener('beforeinstallprompt', f); addEventListener('appinstalled', done); return () => { removeEventListener('beforeinstallprompt', f); removeEventListener('appinstalled', done) } }, [])

  const here = NAV.find(n => n.id === page)!
  const sub = here.subs ? subs[page] : ''
  return (
    <StoreContext.Provider value={{ data, set, say, go }}>
      <header className="top"><img className="logo" src="./mark.png" alt="" /><h1>Tunog<span>Lata</span></h1>{ticking && page !== 'metronome' && <button className="stopclick" onClick={() => { stop(); release(stop) }}>Stop click</button>}{install && !ticking && <button className="install" onClick={() => { void install.prompt(); setInstall(null) }}>Install</button>}<button className="round" aria-label="Settings" onClick={() => setSettings(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5" /><circle cx="16" cy="7" r="2.500" /><circle cx="8" cy="17" r="2.500" /></svg></button></header>
      <main>
        {here.subs && <div className="subnav"><Seg label={here.name} value={sub} options={here.subs} onChange={s => go(`${page}/${s}`)} /></div>}
        {page === 'tuner' && <Tuner />}
        {page === 'metronome' && <Metronome ctl={{ playing: ticking, toggle, now: () => engine.current?.now() ?? null }} />}
        {sub === 'live' && <Detector />}
        {sub === 'tab' && <BassTab />}
        {sub === 'fretboard' && <Fretboard />}
        {sub === 'groove' && <Groove />}
        {sub === 'backing' && <Backing />}
        {sub === 'play' && <PlayAlong />}
        {sub === 'book' && <Songbook />}
        {sub === 'record' && <Recorder />}
        {sub === 'today' && <Today timer={timer} />}
        {sub === 'exercises' && <Exercises />}
        {sub === 'games' && <Games />}
      </main>
      <nav aria-label="Tools">{NAV.map(n => <button key={n.id} aria-current={n.id === page ? 'page' : undefined} onClick={() => go(n.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={n.icon} /></svg><span>{n.name}</span></button>)}</nav>
      {settings && <Settings onClose={() => setSettings(false)} install={install ? () => { void install.prompt(); setInstall(null) } : null} />}
      {msg && <div className="toast" role="status">{msg}</div>}
    </StoreContext.Provider>
  )
}
