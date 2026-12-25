import { useCallback, useEffect, useRef, useState } from 'react'
import { KEY, damage, load, saveBackup, sync, type AppData } from './lib/store'
import { saveFile } from './lib/files'
import { applyAccent } from './lib/accent'
import { setInput } from './lib/input'
import { BandChip, BandProvider } from './ui/Band'
import type { MetroConfig } from './lib/rhythm'
import { needsLoop, startLoop } from './lib/background'
import { fromHash, titleOf, toHash } from './lib/route'
import { release, startMetronome, takeOver, type Metronome as Engine } from './lib/audio'
import { dayKey } from './lib/practice'
import { useWakeLock } from './lib/wake'
import { Icon, Seg, StoreContext, type Store } from './ui/kit'
import { Tuner } from './ui/Tuner'
import { Metronome } from './ui/Metronome'
import { Detector } from './ui/Detector'
import { BassTab } from './ui/BassTab'
import { Backdrop } from './ui/Backdrop'
import { Guard } from './ui/Guard'
import { Home } from './ui/Home'
import { TopSearch } from './ui/Finder'
import { Fretboard } from './ui/Fretboard'
import { Groove } from './ui/Groove'
import { Backing } from './ui/Backing'
import { PlayAlong } from './ui/PlayAlong'
import { Songbook } from './ui/Songbook'
import { Studio } from './ui/Studio'
import { Effects } from './ui/Effects'
import { setFx, setMain } from './lib/fx'
import { audio } from './lib/audio'
import { onFeedback, restartLive, setStrip } from './lib/live'
import { canPickOutput } from './lib/input'
import { BandScreen } from './ui/BandScreen'
import { pluck } from './lib/synth'
import { Exercises, Games, Today } from './ui/Practice'
import { Settings } from './ui/Settings'

// The phone's bottom bar holds five tools. These are reached from Home there, and the side menu on wide screens shows them.
const ON_HOME = ['jam', 'practice']
const NAV: { id: string; name: string; icon: string; hidden?: boolean; subs?: { id: string; name: string }[] }[] = [
  { id: 'home', name: 'Home', icon: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { id: 'tuner', name: 'Tuner', icon: 'M8 3v7a4 4 0 0 0 8 0V3M12 14v7' },
  { id: 'metronome', name: 'Metronome', icon: 'M9 3h6l4 18H5L9 3zM12 15l6-9M6.5 15h11' },
  { id: 'chords', name: 'Listen', hidden: true, icon: 'M5 4v16M12 4v16M19 4v16M3 4h18M3 12h18M3 20h18', subs: [{ id: 'live', name: 'Key and chords' }, { id: 'tab', name: 'Bassline to tab' }] },
  { id: 'fx', name: 'Effects and EQ', hidden: true, icon: '' },
  { id: 'jam', name: 'Jam', icon: 'M4 9c0-2 3.600-3.500 8-3.500S20 7 20 9s-3.600 3.500-8 3.500S4 11 4 9zM4 9v7c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500V9', subs: [{ id: 'fretboard', name: 'Chords' }, { id: 'groove', name: 'Sequencer' }, { id: 'backing', name: 'Backing' }] },
  { id: 'band', name: 'Band', icon: 'M6 4v16M12 4v16M18 4v16M4 9h4M10 15h4M16 7h4', subs: [{ id: 'mix', name: 'Mixer' }, { id: 'takes', name: 'Recordings' }] },
  { id: 'songs', name: 'Songs', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', subs: [{ id: 'play', name: 'Play along' }, { id: 'book', name: 'Songbook' }, { id: 'record', name: 'Recorder' }] },
  { id: 'practice', name: 'Practice', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3', subs: [{ id: 'today', name: 'Today' }, { id: 'exercises', name: 'Exercises' }, { id: 'games', name: 'Games' }] },
]

export function App() {
  const [data, setData] = useState<AppData>(load)
  const ref = useRef(data)
  const set = useCallback<Store['set']>(c => { ref.current = { ...ref.current, ...(typeof c === 'function' ? c(ref.current) : c) }; setData(ref.current) }, [])
  const peek = useCallback(() => ref.current, [])
  // Saves a moment after each change. Songs and lists saved in another tab come in at the same time.
  const [kept, setKept] = useState(true)
  const save = useCallback(() => {
    const r = sync(ref.current)
    setKept(r.ok)
    if (r.data !== ref.current) { ref.current = r.data; setData(r.data) }
  }, [])
  useEffect(() => { const t = setTimeout(save, 200); return () => clearTimeout(t) }, [data, save])
  useEffect(() => {
    const other = (e: StorageEvent) => { if (e.key === KEY) save() }, back = () => { if (!document.hidden) save() }
    addEventListener('pagehide', save); addEventListener('storage', other); document.addEventListener('visibilitychange', back)
    return () => { removeEventListener('pagehide', save); removeEventListener('storage', other); document.removeEventListener('visibilitychange', back) }
  }, [save])
  useEffect(() => { if (!kept) { const t = setInterval(save, 5000); return () => clearInterval(t) } }, [kept, save])
  const [hurt, setHurt] = useState(damage)

  // The screen is in the address, so Back returns to the last tool and Refresh stays where you are.
  const [first] = useState(() => fromHash(location.hash, NAV))
  const [page, setPage] = useState(first.page)
  const [open, setOpen] = useState('')
  const [subs, setSubs] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(NAV.filter(n => n.subs).map(n => [n.id, n.subs![0].id])), [first.page]: first.sub }))
  const at = useRef({ page: first.page, subs }); at.current = { page, subs }
  const show = useCallback((a: string, b: string, what = '') => { setPage(a); setOpen(what); if (b) setSubs(s => ({ ...s, [a]: b })); scrollTo(0, 0) }, [])
  const go = useCallback((p: string, what = '') => {
    const [a, b = at.current.subs[a] ?? ''] = p.split('/'), hash = toHash(a, b)
    // Back goes from tool to tool, not through every tab opened inside one.
    if (hash !== location.hash) try { history[a === at.current.page ? 'replaceState' : 'pushState'](null, '', hash || location.pathname + location.search) } catch { /* the screen still opens */ }
    show(a, b, what)
  }, [show])
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const back = () => {
      const top = [...document.querySelectorAll('dialog[open]')].pop()
      if (top) { // Back closes what is on top first, and asks before losing typed text.
        const { page: a, subs: s } = at.current
        try { history.pushState(null, '', toHash(a, s[a]) || location.pathname + location.search) } catch { /* the pop-up still closes */ }
        top.dispatchEvent(new Event('cancel', { cancelable: true }))
        return
      }
      const r = fromHash(location.hash, NAV); show(r.page, r.sub)
    }
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [show])
  const [settings, setSettings] = useState(false)
  const [msg, setMsg] = useState<{ text: string; undo?: () => void; gone?: boolean } | null>(null)
  const say = useCallback<Store['say']>((text, undo) => setMsg({ text, undo }), [])
  // It fades out before it is taken away.
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(msg.gone ? null : { ...msg, gone: true }), msg.gone ? 200 : msg.undo ? 7000 : 2800); return () => clearTimeout(t) } }, [msg])

  // The metronome lives here so it keeps time while you look at other tools.
  const engine = useRef<Engine | null>(null)
  const from = useRef(0)
  const [ticking, setTicking] = useState(false)
  const stop = useRef(() => {
    if (!engine.current) return
    engine.current.stop(); engine.current = null; setTicking(false)
    if (ref.current.metro.trainer.on && from.current) set(d => ({ metro: { ...d.metro, bpm: from.current } }))
  }).current
  // While following a band, the leader's settings are played. Saved settings stay as they are.
  const leader = useRef<MetroConfig | null>(null)
  const begin = () => {
    takeOver(stop)
    from.current = leader.current ? 0 : ref.current.metro.bpm
    // A band's click has to be lined up with the others, so followers always use the live one.
    const loop = ref.current.background && needsLoop() && !leader.current && !following.current
    const start = loop ? (get: () => MetroConfig, set: (n: number) => void) => startLoop(get, set, () => { stop(); release(stop) }) : startMetronome
    engine.current = start(
      () => { const own = ref.current.metro, l = leader.current; return l ? { ...l, volume: own.volume, sound: own.sound, trainer: own.trainer.on ? { ...l.trainer, on: false } : l.trainer } : own },
      bpm => { if (!leader.current) set(d => ({ metro: { ...d.metro, bpm } })) })
    setTicking(true)
  }
  const toggle = () => {
    if (following.current) return say('The leader controls the click. Leave the band to use your own.')
    if (engine.current) { stop(); release(stop); return }
    begin()
  }
  const following = useRef(false)
  const click = {
    peek: () => engine.current?.peek() ?? null,
    start: () => { stop(); release(stop); begin() },
    stop: () => { stop(); release(stop) },
    follow: (config: MetroConfig | null) => { leader.current = config && { ...config, trainer: { ...config.trainer, on: false } } },
    align: (at: number, beat: number, bar: number) => engine.current?.align(at, beat, bar),
    lock: (on: boolean) => { following.current = on },
  }
  useWakeLock(ticking)

  useEffect(() => setFx(data.fx, data.metro.bpm), [data.fx, data.metro.bpm])
  useEffect(() => applyAccent(data.accent), [data.accent])
  useEffect(() => { setInput(data.input); restartLive() }, [data.input])
  const sunk = useRef(false)
  useEffect(() => {
    if (!canPickOutput() || (!data.output && !sunk.current)) return
    sunk.current = true
    void (audio() as any).setSinkId(data.output).catch(() => say('That output isn’t available, so sound stays where it was.'))
  }, [data.output])
  useEffect(() => setStrip(data.strip, data.monitor), [data.strip, data.monitor])
  useEffect(() => setMain(data.master), [data.master])
  useEffect(() => onFeedback(() => say('Sound stopped: it was feeding back. Use wired headphones, then try again.')), [])

  // Practice session: real elapsed time, saved to the day it started and to the routine item in progress.
  const begun = useRef(0), item = useRef<string | null>(null)
  const [timing, setTiming] = useState(false)
  const [secs, setSecs] = useState(0)
  const saved = (d: AppData, day = dayKey()) => (d.routineDay.day === day ? d.routineDay.secs : {})
  const logTime = useCallback(() => {
    if (!begun.current) return
    const day = dayKey(new Date(begun.current)), s = (Date.now() - begun.current) / 1000, id = item.current
    begun.current = 0
    if (s > 2) set(d => ({ log: { ...d.log, [day]: (d.log[day] ?? 0) + s / 60 }, ...(id ? { routineDay: { day, secs: { ...saved(d, day), [id]: (saved(d, day)[id] ?? 0) + s } } } : {}) }))
  }, [set])
  const switchTo = (id: string | null) => { logTime(); item.current = id; begun.current = Date.now(); setSecs(0) }
  const left = (skip?: string) => ref.current.routine.find(r => r.id !== skip && (saved(ref.current)[r.id] ?? 0) < r.min * 60)?.id ?? null
  useEffect(() => {
    if (!timing) return
    const id = setInterval(() => {
      const s = (Date.now() - begun.current) / 1000, r = ref.current.routine.find(x => x.id === item.current)
      setSecs(s)
      if (r && (saved(ref.current)[r.id] ?? 0) + s >= r.min * 60) {
        // This part is done: a short sound, then on to the next one.
        const next = left(r.id)
        switchTo(next)
        try { pluck(64, 0.3); setTimeout(() => pluck(71, 0.6), 180) } catch { /* sound is off */ }
        say(next ? `Next: ${ref.current.routine.find(x => x.id === next)!.name}` : 'Routine complete')
      }
    }, 500)
    const leave = () => { switchTo(item.current); save() }
    addEventListener('pagehide', leave)
    return () => { clearInterval(id); removeEventListener('pagehide', leave) }
  }, [timing, logTime, save])
  const timer = {
    on: timing, secs, item: timing ? item.current : null,
    spent: (id: string) => (saved(data)[id] ?? 0) + (timing && item.current === id ? secs : 0),
    toggle: () => { if (timing) { logTime(); setSecs(0); setTiming(false) } else { switchTo(left()); setTiming(true) } },
    start: (id: string) => { if (timing && item.current === id) { logTime(); setSecs(0); setTiming(false) } else { switchTo(id); setTiming(true) } },
  }

  const [install, setInstall] = useState<any>(null)
  useEffect(() => { const f = (e: Event) => { e.preventDefault(); setInstall(e) }; const done = () => setInstall(null); addEventListener('beforeinstallprompt', f); addEventListener('appinstalled', done); return () => { removeEventListener('beforeinstallprompt', f); removeEventListener('appinstalled', done) } }, [])

  const ctl = { playing: ticking, toggle, now: () => engine.current?.now() ?? null }
  const here = NAV.find(n => n.id === page)!
  const sub = here.subs ? subs[page] : ''
  useEffect(() => { document.title = titleOf(page, sub, NAV) }, [page, sub])
  return (
    <StoreContext.Provider value={{ data, set, peek, say, go, open }}>
    <BandProvider click={click}>
      <Backdrop />
      <header className="top"><img className="logo" src="./mark.svg" alt="" /><h1 className={page === 'home' ? undefined : 'away'}><span className="brand">KLÉVO</span><span className="where">{here.name}</span></h1><TopSearch />{ticking && page !== 'metronome' && page !== 'home' && <button className="stopclick" onClick={() => { stop(); release(stop) }}>Stop click</button>}<BandChip onOpen={() => go('band')} />{install && !ticking && <button className="install" onClick={() => { void install.prompt(); setInstall(null) }}>Install</button>}<button className="round audio" aria-label="Audio: effects and EQ" aria-pressed={page === 'fx'} onClick={() => go('fx')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" /></svg><span>Audio</span></button><button className="round" aria-label="Settings" onClick={() => setSettings(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 10.3L21.9 10.6L21.9 13.4L19.2 13.7L18.3 15.9L20.0 18.0L18.0 20.0L15.9 18.3L13.7 19.2L13.4 21.9L10.6 21.9L10.3 19.2L8.1 18.3L6.0 20.0L4.0 18.0L5.7 15.9L4.8 13.7L2.1 13.4L2.1 10.6L4.8 10.3L5.7 8.1L4.0 6.0L6.0 4.0L8.1 5.7L10.3 4.8L10.6 2.1L13.4 2.1L13.7 4.8L15.9 5.7L18.0 4.0L20.0 6.0L18.3 8.1zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" /></svg></button></header>
      <main>
        {!kept && <div className="error notice" role="alert"><Icon d="M12 4l9 16H3zM12 10v4M12 17v.5" /><p>Your changes aren’t being saved. This device may be out of space. Keep KLÉVO open and free some space, or save a backup file now.</p>
          <div className="btns"><button onClick={() => void saveBackup(ref.current)}>Save a backup</button></div></div>}
        {hurt && <div className="error notice" role="alert"><Icon d="M12 4l9 16H3zM12 10v4M12 17v.5" /><p>{hurt.copy ? 'Your saved data was damaged, so KLÉVO opened your last good copy. Your newest changes may be missing.' : 'Your saved data was damaged and couldn’t be opened. If you have a backup file, restore it now.'}</p>
          <div className="btns"><button onClick={() => void saveFile('klevo-damaged-data.txt', new Blob([hurt.text], { type: 'text/plain' }))}>Save the damaged data</button>{!hurt.copy && <button onClick={() => setSettings(true)}>Restore a backup</button>}<button onClick={() => setHurt(null)}>Close</button></div></div>}
        {page !== 'home' && <h2 className="pagetitle">{here.name}</h2>}
        {here.subs && <div className="subnav"><Seg label={here.name} value={sub} options={here.subs} onChange={s => go(`${page}/${s}`)} /></div>}
        <Guard key={`${page}/${sub}`} onHome={() => go('home')}>
        {page === 'home' && <Home metro={ctl} timer={timer} />}
        {page === 'fx' && <Effects />}
        {page === 'tuner' && <Tuner />}
        {sub === 'mix' && <BandScreen />}
        {sub === 'takes' && <Studio band />}
        {page === 'metronome' && <Metronome ctl={ctl} />}
        {sub === 'live' && <Detector />}
        {sub === 'tab' && <BassTab />}
        {sub === 'fretboard' && <Fretboard />}
        {sub === 'groove' && <Groove />}
        {sub === 'backing' && <Backing />}
        {sub === 'play' && <PlayAlong />}
        {sub === 'book' && <Songbook metro={ctl} />}
        {sub === 'record' && <Studio />}
        {sub === 'today' && <Today timer={timer} />}
        {sub === 'exercises' && <Exercises />}
        {sub === 'games' && <Games />}
        </Guard>
      </main>
      <nav aria-label="Tools">{NAV.filter(n => !n.hidden).map(n => <button key={n.id} className={ON_HOME.includes(n.id) ? 'extra' : n.id === 'home' && (here.hidden || ON_HOME.includes(page)) ? 'standin' : undefined} aria-current={n.id === page ? 'page' : undefined} onClick={() => go(n.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={n.icon} /></svg><span>{n.name}</span></button>)}<button className="extra last" onClick={() => setSettings(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 10.3L21.9 10.6L21.9 13.4L19.2 13.7L18.3 15.9L20.0 18.0L18.0 20.0L15.9 18.3L13.7 19.2L13.4 21.9L10.6 21.9L10.3 19.2L8.1 18.3L6.0 20.0L4.0 18.0L5.7 15.9L4.8 13.7L2.1 13.4L2.1 10.6L4.8 10.3L5.7 8.1L4.0 6.0L6.0 4.0L8.1 5.7L10.3 4.8L10.6 2.1L13.4 2.1L13.7 4.8L15.9 5.7L18.0 4.0L20.0 6.0L18.3 8.1zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" /></svg><span>Settings</span></button></nav>
      {settings && <Settings onClose={() => setSettings(false)} install={install ? () => { void install.prompt(); setInstall(null) } : null} />}
      {msg && <div className={'toast' + (msg.undo ? ' undo' : '') + (msg.gone ? ' gone' : '')} role="status"><span>{msg.text}</span>{msg.undo && <button disabled={msg.gone} onClick={() => { setMsg({ ...msg, gone: true }); msg.undo!() }}>Undo</button>}</div>}
    </BandProvider>
    </StoreContext.Provider>
  )
}
