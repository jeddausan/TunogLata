import { useState } from 'react'
import { ARPEGGIOS, SCALES } from '../lib/theory'
import { dayKey, EXERCISES, streak } from '../lib/practice'
import { STYLES } from '../lib/styles'
import { noteName } from '../lib/music'
import { spell } from '../lib/harmony'
import { useTuning } from './Fretboard'
import type { MetroControl } from './Metronome'
import type { TimerControl } from './Practice'
import { Icon, PLAY, Ring, Sheet, STOP, Toggle, useStore } from './kit'

const GROUPS = ['All', 'Tune', 'Rhythm', 'Harmony', 'Songs', 'Practice'] as const
type Group = (typeof GROUPS)[number]
export const ICONS: Record<string, string> = {
  fx: 'M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4',
  tuner: 'M8 3v7a4 4 0 0 0 8 0V3M12 14v7', metronome: 'M9 3h6l4 18H5L9 3zM12 15l6-9M6.500 15h11',
  'chords/live': 'M4 12h2l2-6 3 12 3-15 3 12 1.500-3H21', 'chords/tab': 'M3 6h18M3 10h18M3 14h18M3 18h18M8 4v4M14 12v4',
  'jam/fretboard': 'M5 4v16M12 4v16M19 4v16M3 4h18M3 12h18M3 20h18', 'jam/groove': 'M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 15h4v4H4zM10 15h4v4h-4zM16 15h4v4h-4z',
  'jam/backing': 'M4 9c0-2 3.600-3.500 8-3.500S20 7 20 9s-3.600 3.500-8 3.500S4 11 4 9zM4 9v7c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500V9',
  'songs/play': 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 'songs/book': 'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  'songs/record': 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', 'practice/exercises': 'M4 8v8M7 6v12M17 6v12M20 8v8M7 12h10', 'practice/games': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
}

export function Home({ metro, timer }: { metro: MetroControl; timer: TimerControl }) {
  const { data, set, go } = useStore()
  const tuning = useTuning()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<Group>('All')
  const [pinning, setPinning] = useState(false)
  const today = (data.log[dayKey()] ?? 0) + timer.secs / 60, days = streak({ ...data.log, ...(today > 0.5 ? { [dayKey()]: today } : {}) })
  const n = (c: number, one: string) => `${c} ${one}${c === 1 ? '' : 's'}`

  const tools: { to: string; name: string; note: string; group: Group; words?: string }[] = [
    { to: 'chords/live', name: 'Key and chords', note: 'Hears the key and chords', group: 'Harmony', words: 'detect detector listen' },
    { to: 'chords/tab', name: 'Bassline to tab', note: 'Play a line, get the tab', group: 'Harmony', words: 'detect transcribe' },
    { to: 'jam/fretboard', name: 'Chords and scales', note: `${spell(data.fret.root, null)} ${[...SCALES, ...ARPEGGIOS].find(s => s.id === data.fret.shape)!.name}`, group: 'Harmony', words: 'fretboard scale arpeggio neck voicing progression' },
    { to: 'jam/groove', name: 'Beat Sequencer', note: `${data.groove.bpm} bpm, ${n(data.grooves.length, 'saved groove')}`, group: 'Rhythm', words: 'groove drums pattern finger drumming' },
    { to: 'jam/backing', name: 'Backing', note: `${STYLES.find(s => s.id === data.backing.style)!.name}, ${data.backing.bpm} bpm`, group: 'Rhythm', words: 'jam track progression band' },
    { to: 'fx', name: 'Effects and EQ', note: data.fx.on ? 'On' : 'Off', group: 'Harmony', words: 'reverb delay compressor equalizer sound' },
    { to: 'songs/play', name: 'Play along', note: 'Search songs, loop, slow down', group: 'Songs', words: 'audio mp3 speed pitch youtube find music' },
    { to: 'songs/book', name: 'Songbook', note: `${n(data.songs.length, 'song')}, ${n(data.setlists.length, 'setlist')}`, group: 'Songs', words: 'lyrics chords stage' },
    { to: 'songs/record', name: 'Multi-track Recorder', note: 'Layer your ideas', group: 'Songs', words: 'record take mic' },
    { to: 'practice/exercises', name: 'Exercises', note: `${EXERCISES.length} exercises with scoring`, group: 'Practice', words: 'score technique' },
    { to: 'practice/games', name: 'Games', note: 'Fretboard and ear training', group: 'Practice', words: 'interval find note' },
  ]
  const show = (g: Group) => group === 'All' || group === g
  const hit = (s: string) => q.trim().toLowerCase().split(/\s+/).every(w => s.toLowerCase().includes(w))
  const found: { key: string; name: string; kind: string; open: () => void }[] = q.trim() ? [
    ...[{ to: 'tuner', name: 'Tuner', words: 'tune pitch' }, { to: 'metronome', name: 'Metronome', words: 'click tempo bpm' }, { to: 'practice/today', name: 'Practice tracker', words: 'goal streak timer today' }, ...tools].filter(t => hit(`${t.name} ${t.words ?? ''}`)).map(t => ({ key: t.to, name: t.name, kind: 'Tool', open: () => go(t.to) })),
    ...data.songs.filter(s => hit(`${s.title} ${s.artist}`)).map(s => ({ key: s.id, name: s.title, kind: 'Song', open: () => go('songs/book', s.id) })),
    ...data.backings.filter(b => hit(b.name)).map(b => ({ key: b.id, name: b.name, kind: 'Backing track', open: () => { set({ backing: b.setup }); go('jam/backing') } })),
    ...data.grooves.filter(g => hit(g.name)).map(g => ({ key: g.id, name: g.name, kind: 'Groove', open: () => { set({ groove: { bpm: g.bpm, root: g.root, data: g.data } }); go('jam/groove') } })),
    ...SCALES.filter(s => hit(`${s.name} scale`)).map(s => ({ key: s.id, name: s.name, kind: 'Scale', open: () => { set(d => ({ fret: { ...d.fret, shape: s.id } })); go('jam/fretboard') } })),
    ...ARPEGGIOS.filter(s => hit(`${s.name} arpeggio`)).map(s => ({ key: s.id, name: s.name, kind: 'Arpeggio', open: () => { set(d => ({ fret: { ...d.fret, shape: s.id } })); go('jam/fretboard') } })),
    ...EXERCISES.filter(e => hit(`${e.name} exercise`)).map(e => ({ key: e.id, name: e.name, kind: 'Exercise', open: () => go('practice/exercises', e.id) })),
  ] : []

  const card = (t: (typeof tools)[number]) => <button key={t.to} className="card" onClick={() => go(t.to)}><Icon d={ICONS[t.to]} /><strong>{t.name}</strong><small>{t.note}</small></button>
  const pinned = tools.filter(t => data.pins.includes(t.to) && show(t.group)), rest = tools.filter(t => !data.pins.includes(t.to) && show(t.group))

  return (
    <section className="page home">
      <input type="search" className="search" aria-label="Search" placeholder="Search tools, scales, tracks..." value={q} onChange={e => setQ(e.target.value)} />
      {q.trim() ? <>
        {found.length === 0 && <p className="hint">Nothing found. Try “pentatonic”, “tempo” or a song title.</p>}
        {found.slice(0, 20).map(f => <button key={f.key} className="rowmain" onClick={f.open}><strong>{f.name}</strong><span>{f.kind}</span></button>)}
      </> : <>
        <div className="filters" role="radiogroup" aria-label="Show">{GROUPS.map(g => <button key={g} role="radio" aria-checked={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div>
        {pinned.length > 0 && <div className="tools">{pinned.map(card)}</div>}
        {show('Tune') && <button className="card widget new" onClick={() => go('tuner')}><Icon d={ICONS.tuner} /><div><strong>Tuner</strong><small>{tuning.group}, {tuning.name}</small></div><b>{tuning.notes.map(noteName).join(' ')}</b></button>}
        {show('Rhythm') && <div className="card widget"><button className="open" onClick={() => go('metronome')}><Icon d={ICONS.metronome} /><div><strong>Metronome</strong><small>{data.metro.meter === 'custom' ? `${data.metro.beats.length} beats` : data.metro.meter}</small></div><b className="big-num">{data.metro.bpm}<small> bpm</small></b></button><button className={metro.playing ? 'play live' : 'play'} aria-label={metro.playing ? 'Stop metronome' : 'Start metronome'} onClick={metro.toggle}><Icon d={metro.playing ? STOP : PLAY} /></button></div>}
        {show('Practice') && <button className="card widget" onClick={() => go('practice/today')}><Ring size={48} value={today / data.goal}><b>{Math.floor(today)}</b></Ring><div><strong>Practice tracker</strong><small>{Math.floor(today)} of {data.goal} min today</small></div>{days > 0 && <span className="badge">{n(days, 'day')}</span>}</button>}
        <div className="tools">{rest.map(card)}</div>
        <button className="quiet" onClick={() => setPinning(true)}>Pin tools to the top</button>
      </>}
      {pinning && <Sheet menu title="Pin tools" onClose={() => setPinning(false)}>
        {tools.map(t => <Toggle key={t.to} label={t.name} on={data.pins.includes(t.to)} onChange={on => set(d => ({ pins: on ? [...d.pins, t.to] : d.pins.filter(x => x !== t.to) }))} />)}
      </Sheet>}
    </section>
  )
}
