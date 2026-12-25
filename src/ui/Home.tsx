import { useState } from 'react'
import { dayKey, streak } from '../lib/practice'
import { noteName } from '../lib/music'
import type { MetroConfig } from '../lib/rhythm'
import { GROUPS, NOTHING, count, useFinder, useTools } from './Finder'
import { useTuning } from './Fretboard'
import type { MetroControl } from './Metronome'
import type { TimerControl } from './Practice'
import { Icon, PLAY, Ring, Sheet, STOP, Toggle, useFrame, useStore } from './kit'

export const ICONS: Record<string, string> = {
  fx: 'M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4',
  tuner: 'M8 3v7a4 4 0 0 0 8 0V3M12 14v7', metronome: 'M9 3h6l4 18H5L9 3zM12 15l6-9M6.500 15h11',
  'chords/live': 'M4 12h2l2-6 3 12 3-15 3 12 1.500-3H21', 'chords/tab': 'M3 6h18M3 10h18M3 14h18M3 18h18M8 4v4M14 12v4',
  'jam/fretboard': 'M5 4v16M12 4v16M19 4v16M3 4h18M3 12h18M3 20h18', 'jam/groove': 'M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 15h4v4H4zM10 15h4v4h-4zM16 15h4v4h-4z',
  'jam/backing': 'M4 9c0-2 3.600-3.500 8-3.500S20 7 20 9s-3.600 3.500-8 3.500S4 11 4 9zM4 9v7c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500V9',
  'songs/play': 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 'songs/book': 'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  'songs/record': 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', 'practice/exercises': 'M4 8v8M7 6v12M17 6v12M20 8v8M7 12h10', 'practice/games': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
}

/** The tuner's scale: the line in the middle is where a string is in tune. */
const Scale = () => <svg className="strip-scale" viewBox="0 0 244 40" preserveAspectRatio="none" aria-hidden="true">
  <path d={Array.from({ length: 41 }, (_, i) => { const h = i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4; return `M${2 + i * 6} ${20 - h}V${20 + h}` }).join('')} /><path className="mid" d="M122 4V36" /></svg>

/** The bar as set in Metronome: accents in the accent colour, silent beats hollow. It follows the click while it runs. */
function Beats({ metro, beats }: { metro: MetroControl; beats: MetroConfig['beats'] }) {
  const [at, setAt] = useState<string>()
  useFrame(metro.playing, () => { const c = metro.now(); setAt(c ? `${c.bar}/${c.beat}` : undefined) })
  const [bar, beat] = metro.playing && at ? at.split('/').map(Number) : []
  return <div className="strip-beats" aria-hidden="true">{beats.map((l, i) => <i key={beat === i ? `${i} ${bar}` : i} className={`lv${l}${beat === i ? ' hit' : ''}`} />)}</div>
}

export function Home({ metro, timer }: { metro: MetroControl; timer: TimerControl }) {
  const { data, set, go } = useStore()
  const tuning = useTuning()
  const [q, setQ] = useState('')
  const [pinning, setPinning] = useState(false)
  const today = (data.log[dayKey()] ?? 0) + timer.secs / 60, days = streak({ ...data.log, ...(today > 0.5 ? { [dayKey()]: today } : {}) })
  const tools = useTools(), found = useFinder(q)

  // Pinned tools get their own group at the front; every tool is listed once.
  const lists = [{ name: 'Pinned', items: tools.filter(t => data.pins.includes(t.to)) },
    ...GROUPS.map(g => ({ name: g as string, items: tools.filter(t => t.group === g && !data.pins.includes(t.to)) }))].filter(l => l.items.length > 0)

  return (
    <section className="page home">
      <input type="search" className="search" aria-label="Search" placeholder="Search tools, scales, tracks..." value={q} onChange={e => setQ(e.target.value)} />
      {q.trim() ? <>
        {found.length === 0 && <p className="hint">{NOTHING}</p>}
        {found.map(f => <button key={f.kind + f.key} className="rowmain" onClick={f.open}><strong>{f.name}</strong><span>{f.kind}</span></button>)}
      </> : <>
        <button className="card widget new" onClick={() => go('tuner')}>
          <span className="head"><Icon d={ICONS.tuner} /><span><strong>Tuner</strong><small>{tuning.group}, {tuning.name}</small></span><b>{tuning.notes.map(noteName).join(' ')}</b></span><Scale /></button>
        <div className="card widget">
          <div className="head"><button className="open" onClick={() => go('metronome')}><Icon d={ICONS.metronome} /><span><strong>Metronome</strong><small>{data.metro.meter === 'custom' ? `${data.metro.beats.length} beats` : data.metro.meter}</small></span><b className="big-num">{data.metro.bpm}<small> bpm</small></b></button><button className={metro.playing ? 'play live' : 'play'} aria-label={metro.playing ? 'Stop metronome' : 'Start metronome'} onClick={metro.toggle}><Icon d={metro.playing ? STOP : PLAY} /></button></div>
          <Beats metro={metro} beats={data.metro.beats} /></div>
        <button className="card widget goal" onClick={() => go('practice/today')}>
          <strong>Practice tracker</strong><span className="head"><Ring size={56} value={today / data.goal}><b>{Math.floor(today)}</b></Ring><span><strong>{Math.floor(today)} of {data.goal} min today</strong><small>{days ? `Daily streak: ${count(days, 'day')}` : 'Play today to start a streak'}</small></span></span></button>
        <div className="toollists">
          {lists.map(l => <div key={l.name} className="toollist">
            <h2>{l.name}</h2>
            {l.items.map(t => <button key={t.to} onClick={() => go(t.to)}><Icon d={ICONS[t.to]} /><span><strong>{t.name}</strong><small>{t.note}</small></span></button>)}
          </div>)}
        </div>
        <button className="pinbtn" onClick={() => setPinning(true)}>Choose pinned tools</button>
      </>}
      {pinning && <Sheet menu title="Pin tools" onClose={() => setPinning(false)}>
        {tools.map(t => <Toggle key={t.to} label={t.name} on={data.pins.includes(t.to)} onChange={on => set(d => ({ pins: on ? [...d.pins, t.to] : d.pins.filter(x => x !== t.to) }))} />)}
      </Sheet>}
    </section>
  )
}
