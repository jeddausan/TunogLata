import { useEffect, useRef, useState } from 'react'
import { EAR_LEVELS, EXERCISES, INTERVAL_NAMES, dayKey, streak, type Exercise } from '../lib/practice'
import { tab } from '../lib/theory'
import { NOTE_NAMES } from '../lib/music'
import { audio, release, startSteps, takeOver } from '../lib/audio'
import { bass, channel, drum, mix, pluck } from '../lib/synth'
import { useWakeLock } from '../lib/wake'
import { Pick, Seg, Stepper, Toggle, clock, useFrame, useStore } from './kit'
import { Neck } from './Neck'
import { useTuning } from './Fretboard'

export interface TimerControl { on: boolean; secs: number; toggle: () => void }

export function Today({ timer }: { timer: TimerControl }) {
  const { data, set } = useStore()
  const today = (data.log[dayKey()] ?? 0) + timer.secs / 60
  const n = streak({ ...data.log, ...(today > 0.5 ? { [dayKey()]: today } : {}) })
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { k: dayKey(d), name: d.toLocaleDateString(undefined, { weekday: 'short' }), min: i === 6 ? today : data.log[dayKey(d)] ?? 0 } })
  const top = Math.max(data.goal, ...days.map(d => d.min))
  const total = Object.values(data.log).reduce((a, b) => a + b, 0) + timer.secs / 60
  return (
    <section className="page">
      <div className="today"><strong>{Math.floor(today)}<small> of {data.goal} min today</small></strong><progress value={Math.min(1, today / data.goal)} /><p>{today >= data.goal ? 'Goal reached. ' : ''}{n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} in a row.` : 'Start today to begin a streak.'}</p></div>
      <button className={timer.on ? 'big live new' : 'big new'} onClick={timer.toggle}>{timer.on ? `Stop timer ${clock(timer.secs)}` : 'Start practice timer'}</button>
      <p className="hint">The timer keeps running while you use the other tools.</p>
      <h2>Last 7 days</h2>
      <div className="week">{days.map(d => <div key={d.k}><b>{Math.round(d.min) || ''}</b><i className={d.min >= data.goal ? 'met' : ''} style={{ height: `${(d.min / top) * 90}px` }} /><span>{d.name}</span></div>)}</div>
      <p className="hint">{total >= 60 ? `${(total / 60).toFixed(1)} hours` : `${Math.round(total)} minutes`} practiced in total.</p>
      <Stepper start label="Daily goal" unit=" min" value={data.goal} min={5} max={240} step={5} onChange={goal => set({ goal })} />
    </section>
  )
}

export function Exercises() {
  const [open, setOpen] = useState(EXERCISES[0].id)
  return <section className="page">{EXERCISES.map(e => <div key={e.id} className="ex"><button className="rowmain" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? '' : e.id)}><strong>{e.name}</strong><span>{e.bpm} bpm to start</span></button>{open === e.id && <Player ex={e} />}</div>)}<p className="hint">Tabs are for a 4-string bass in standard tuning. On a 5-string, start from your E string.</p></section>
}

function Player({ ex }: { ex: Exercise }) {
  const [bpm, setBpm] = useState(ex.bpm)
  const [note, setNote] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(-1)
  const live = useRef({ bpm, note })
  live.current = { bpm, note }
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  useWakeLock(playing)
  const stop = useRef(() => { run.current?.stop(); run.current = null; setPlaying(false); setAt(-1) }).current
  useEffect(() => () => { stop(); release(stop) }, [stop])
  const bars = ex.notes.length / 8
  const toggle = () => {
    if (playing) return stop()
    takeOver(stop)
    const out = channel()
    const r = startSteps(() => live.current.bpm, (bar, s, t0) => {
      const b = run.current?.tempo() ?? live.current.bpm, t = t0 + (s * 15) / b
      if (s % 4 === 0) drum(bar === 0 ? 'clap' : 'hat', t, out)
      if (bar === 0 || s % 2 || !live.current.note) return
      const n = ex.notes[((bar - 1) % bars) * 8 + s / 2]
      if (n) bass(28 + n[0] * 5 + n[1], t, 27 / b, out)
    })
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  useFrame(playing, () => { const p = run.current?.at(); if (p) { const i = p.bar === 0 ? -1 : ((p.bar - 1) % bars) * 8 + (p.step >> 1); if (i !== at) setAt(i) } })
  return (
    <div className="inset">
      <p>{ex.goal}</p>
      {Array.from({ length: Math.ceil(bars / 2) }, (_, k) => {
        const part = ex.notes.slice(k * 16, k * 16 + 16), here = at >= k * 16 && at < k * 16 + 16 ? at - k * 16 : -1
        // Column of the current note: string name, bar lines and two-digit frets all take space.
        const col = here < 0 ? 0 : 2 + part.slice(0, here).reduce((w, n, i) => w + (n && n[1] > 9 ? 3 : 2) + ((i + 1) % 8 === 0 ? 1 : 0), 0)
        return <div className="tabbox" key={k}><pre className="tab">{here >= 0 && <i style={{ left: `${col}ch` }} />}{tab(part)}</pre></div>
      })}
      <Stepper label="Tempo" unit=" bpm" value={bpm} min={40} max={200} step={5} onChange={setBpm} />
      <Toggle label="Hear the bass notes" on={note} onChange={setNote} />
      <button className={playing ? 'big live' : 'big'} onClick={toggle}>{playing ? 'Stop' : 'Play along'}</button>
    </div>
  )
}

const rand = (n: number) => Math.floor(Math.random() * n)

export function Games() {
  const [game, setGame] = useState<'neck' | 'ear'>('neck')
  return <section className="page"><Seg label="Game" value={game} options={[{ id: 'neck', name: 'Find the note' }, { id: 'ear', name: 'Ear training' }]} onChange={setGame} />{game === 'neck' ? <FindNote /> : <Ear />}</section>
}

function useScore(id: string) {
  const { data, set } = useStore()
  const [run, setRun] = useState(0)
  const best = data.best[id] ?? 0
  return { run, best: Math.max(best, run), right: () => { const n = run + 1; setRun(n); if (n > best) set(d => ({ best: { ...d.best, [id]: n } })) }, wrong: () => setRun(0), reset: () => setRun(0) }
}
const Score = ({ s }: { s: { run: number; best: number } }) => <p className="score new"><span>Right in a row <b>{s.run}</b></span><span>Best <b>{s.best}</b></span></p>

function FindNote() {
  const { data } = useStore()
  const tuning = useTuning()
  const s = useScore('neck')
  const [naturals, setNaturals] = useState(true)
  const pool = naturals ? [0, 2, 4, 5, 7, 9, 11] : [...Array(12).keys()]
  const make = (prev?: { pc: number; str: number }) => { let q; do q = { pc: pool[rand(pool.length)], str: rand(tuning.notes.length) }; while (prev && q.pc === prev.pc && q.str === prev.str); return q }
  const [q, setQ] = useState(() => make())
  const [mark, setMark] = useState<{ s: number; f: number; ok: boolean } | null>(null)
  const wait = useRef(0)
  useEffect(() => () => clearTimeout(wait.current), [])
  const tapNeck = (m: number, str: number, f: number) => {
    if (mark?.ok) return
    pluck(m, 0.7)
    const ok = str === q.str && m % 12 === q.pc
    setMark({ s: str, f, ok })
    if (ok) { s.right(); wait.current = window.setTimeout(() => { setMark(null); setQ(make(q)) }, 700) } else s.wrong()
  }
  return <>
    <div className="ask new"><strong>{NOTE_NAMES[q.pc]}</strong><span>Find it on the {NOTE_NAMES[tuning.notes[q.str] % 12]} string (string {tuning.notes.length - q.str})</span></div>
    <Neck key={String(data.lefty)} notes={tuning.notes} frets={12} lefty={data.lefty} onTap={tapNeck} dot={(m, st, f) => (mark && mark.s === st && mark.f === f ? { text: mark.ok ? '✓' : NOTE_NAMES[m % 12], root: mark.ok } : st === q.str && !f ? { text: '?', faint: true } : null)} />
    <p className="hint" role="status">{mark ? (mark.ok ? 'Right.' : `Not that one. ${mark.s !== q.str ? 'Look on the string marked with “?”.' : 'The label shows the note you tapped.'}`) : 'Scroll the neck sideways to reach every fret.'}</p>
    <Score s={s} /><Toggle label="Natural notes only" on={naturals} onChange={v => { setNaturals(v); s.reset() }} />
  </>
}

function Ear() {
  const [level, setLevel] = useState('easy')
  const s = useScore('ear-' + level)
  const set = EAR_LEVELS.find(l => l.id === level)!.intervals
  const [q, setQ] = useState<{ root: number; gap: number } | null>(null)
  const [tried, setTried] = useState<number[]>([])
  const done = q && tried.includes(q.gap)
  const sound = (x: { root: number; gap: number }) => { const t = audio().currentTime + 0.03; bass(x.root, t, 0.7, mix()); bass(x.root + x.gap, t + 0.7, 0.9, mix()) }
  const next = () => { const x = { root: 31 + rand(10), gap: set[rand(set.length)] }; setQ(x); setTried([]); sound(x) }
  const guess = (g: number) => { if (!q || done) return; if (g === q.gap) { if (!tried.length) s.right() } else s.wrong(); setTried([...tried, g]) }
  return <>
    <Pick start label="Level" value={level} onChange={v => { setLevel(v); setQ(null); setTried([]); s.reset() }}>{EAR_LEVELS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</Pick>
    <div className="ask words new"><strong>{done ? INTERVAL_NAMES[q!.gap] : '?'}</strong><span role="status">{!q ? 'You hear two notes. Name the distance between them.' : done ? 'Right.' : tried.length ? 'Not that one. Listen again.' : 'How far apart are the notes?'}</span></div>
    <div className="two"><button className="big" onClick={() => (q && !done ? sound(q) : next())}>{!q ? 'Start' : done ? 'Next' : 'Hear it again'}</button></div>
    <div className="answers new">{set.map(g => <button key={g} disabled={!q || (tried.includes(g) && g !== q.gap)} className={done && g === q!.gap ? 'ok' : ''} onClick={() => guess(g)}>{INTERVAL_NAMES[g]}</button>)}</div>
    <Score s={s} />
  </>
}
