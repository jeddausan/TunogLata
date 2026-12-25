import { useEffect, useRef, useState } from 'react'
import { ARPEGGIOS, SCALES } from '../lib/theory'
import { EXERCISES } from '../lib/practice'
import { STYLES } from '../lib/styles'
import { spell } from '../lib/harmony'
import { Icon, useStore } from './kit'

export const GROUPS = ['Harmony', 'Rhythm', 'Songs', 'Practice'] as const
export interface Tool { to: string; name: string; note: string; group: (typeof GROUPS)[number]; words: string }
export const count = (c: number, one: string) => `${c} ${one}${c === 1 ? '' : 's'}`

/** Every tool that isn't one of the three cards on Home, with what it is set to. */
export function useTools(): Tool[] {
  const { data } = useStore()
  return [
    { to: 'chords/live', name: 'Key and chords', note: 'Hears the key and chords', group: 'Harmony', words: 'detect detector listen' },
    { to: 'chords/tab', name: 'Bassline to tab', note: 'Play a line, get the tab', group: 'Harmony', words: 'detect transcribe' },
    { to: 'jam/fretboard', name: 'Chords and scales', note: `${spell(data.fret.root, null)} ${[...SCALES, ...ARPEGGIOS].find(s => s.id === data.fret.shape)!.name}`, group: 'Harmony', words: 'fretboard scale arpeggio neck voicing progression' },
    { to: 'jam/groove', name: 'Beat Sequencer', note: `${data.groove.bpm} bpm, ${count(data.grooves.length, 'saved groove')}`, group: 'Rhythm', words: 'groove drums pattern finger drumming' },
    { to: 'jam/backing', name: 'Backing', note: `${STYLES.find(s => s.id === data.backing.style)!.name}, ${data.backing.bpm} bpm`, group: 'Rhythm', words: 'jam track progression band' },
    { to: 'fx', name: 'Effects and EQ', note: data.fx.on ? 'On' : 'Off', group: 'Harmony', words: 'reverb delay compressor equalizer sound' },
    { to: 'songs/play', name: 'Play along', note: 'Find a song and its chords', group: 'Songs', words: 'audio mp3 speed pitch youtube search music' },
    { to: 'songs/book', name: 'Songbook', note: `${count(data.songs.length, 'song')}, ${count(data.setlists.length, 'setlist')}`, group: 'Songs', words: 'lyrics chords stage' },
    { to: 'songs/record', name: 'Multi-track Recorder', note: 'Layer your ideas', group: 'Songs', words: 'record take mic' },
    { to: 'practice/exercises', name: 'Exercises', note: `${EXERCISES.length} exercises with scoring`, group: 'Practice', words: 'score technique' },
    { to: 'practice/games', name: 'Games', note: 'Fretboard and ear training', group: 'Practice', words: 'interval find note' },
  ]
}

export interface Hit { key: string; name: string; kind: string; open: () => void }
/** Tools, songs, scales and exercises whose name has every word typed. */
export function useFinder(q: string): Hit[] {
  const { data, set, go } = useStore(), tools = useTools()
  if (!q.trim()) return []
  const hit = (s: string) => q.trim().toLowerCase().split(/\s+/).every(w => s.toLowerCase().includes(w))
  const screens = [{ to: 'tuner', name: 'Tuner', words: 'tune pitch' }, { to: 'metronome', name: 'Metronome', words: 'click tempo bpm' }, { to: 'practice/today', name: 'Practice tracker', words: 'goal streak timer today' }, { to: 'band/mix', name: 'Band', words: 'mixer play together devices' }, ...tools]
  return [
    ...screens.filter(t => hit(`${t.name} ${t.words}`)).map(t => ({ key: t.to, name: t.name, kind: 'Tool', open: () => go(t.to) })),
    ...data.songs.filter(s => hit(`${s.title} ${s.artist}`)).map(s => ({ key: s.id, name: s.title, kind: 'Song', open: () => go('songs/book', s.id) })),
    ...data.backings.filter(b => hit(b.name)).map(b => ({ key: b.id, name: b.name, kind: 'Backing track', open: () => { set({ backing: b.setup }); go('jam/backing') } })),
    ...data.grooves.filter(g => hit(g.name)).map(g => ({ key: g.id, name: g.name, kind: 'Groove', open: () => { set({ groove: { bpm: g.bpm, root: g.root, data: g.data } }); go('jam/groove') } })),
    ...SCALES.filter(s => hit(`${s.name} scale`)).map(s => ({ key: s.id, name: s.name, kind: 'Scale', open: () => { set(d => ({ fret: { ...d.fret, shape: s.id } })); go('jam/fretboard') } })),
    ...ARPEGGIOS.filter(s => hit(`${s.name} arpeggio`)).map(s => ({ key: s.id, name: s.name, kind: 'Arpeggio', open: () => { set(d => ({ fret: { ...d.fret, shape: s.id } })); go('jam/fretboard') } })),
    ...EXERCISES.filter(e => hit(`${e.name} exercise`)).map(e => ({ key: e.id, name: e.name, kind: 'Exercise', open: () => go('practice/exercises', e.id) })),
  ].slice(0, 20)
}
export const NOTHING = 'Nothing found. Try “pentatonic”, “tempo” or a song title.'

const MAC = /Mac/.test(navigator.platform)
/** The search in the laptop's top bar. It opens over any screen, so what you are playing goes on. */
export function TopSearch() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0), [open, setOpen] = useState(false)
  const box = useRef<HTMLInputElement>(null), found = useFinder(open ? q : ''), show = open && !!q.trim()
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'k' && (MAC ? e.metaKey : e.ctrlKey) && !document.querySelector('dialog[open]') && box.current?.offsetParent) { e.preventDefault(); box.current.focus(); box.current.select() } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const pick = (f?: Hit) => { if (!f) return; f.open(); setQ(''); setOpen(false); box.current?.blur() }
  return (
    <div className="topsearch" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4" />
      <input ref={box} type="search" role="combobox" aria-label="Search" aria-expanded={show} aria-controls="topfound" aria-autocomplete="list" aria-activedescendant={show && found[at] ? `found${at}` : undefined}
        placeholder={`Search tools, scales, tracks… (${MAC ? '⌘K' : 'Ctrl K'})`} value={q} onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setAt(0); setOpen(true) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) setAt((at + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length) }
          else if (e.key === 'Enter') pick(found[at])
          else if (e.key === 'Escape') { if (q) { e.preventDefault(); setQ('') } else box.current?.blur() }
        }} />
      {show && <div className="topfound" id="topfound" role="listbox" aria-label="Results">
        {found.length === 0 && <p className="hint">{NOTHING}</p>}
        {found.map((f, i) => <button key={f.kind + f.key} id={`found${i}`} role="option" aria-selected={i === at} tabIndex={-1} ref={i === at ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined} onPointerDown={e => e.preventDefault()} onClick={() => pick(f)}><strong>{f.name}</strong><span>{f.kind}</span></button>)}
      </div>}
    </div>
  )
}
