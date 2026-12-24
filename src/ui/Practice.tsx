import { useEffect, useRef, useState } from 'react'
import { EAR_LEVELS, EXERCISES, INTERVAL_NAMES, dayKey, streak, type Exercise } from '../lib/practice'
import { tab } from '../lib/theory'
import { NOTE_NAMES } from '../lib/music'
import { audio, capture, micProblem, openMic, release, startSteps, takeOver, type Capture, type Mic } from '../lib/audio'
import { findNotes, judge, percent, type Judged, type Mark } from '../lib/notes'
import { checkTiming } from '../lib/timing'
import { bass, channel, drum, mix, pluck } from '../lib/synth'
import { useWakeLock } from '../lib/wake'
import { newId } from '../lib/store'
import { Delete, Icon, PLAY, Pick, Ring, STOP, Seg, Stepper, Toggle, clock, useFrame, useStore } from './kit'
import { Neck } from './Neck'
import { useTuning } from './Fretboard'

export interface TimerControl { on: boolean; secs: number; item: string | null; /** Seconds done today on a routine item, live. */ spent: (id: string) => number; toggle: () => void; start: (id: string) => void }

export function Today({ timer }: { timer: TimerControl }) {
  const { data, set } = useStore()
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState('')
  const today = (data.log[dayKey()] ?? 0) + timer.secs / 60
  const n = streak({ ...data.log, ...(today > 0.5 ? { [dayKey()]: today } : {}) })
  // This week, Monday to Sunday.
  const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + back); return d }
  const days = Array.from({ length: 7 }, (_, i) => { const d = day(i), k = dayKey(d); return { k, name: d.toLocaleDateString(undefined, { weekday: 'short' }), min: k === dayKey() ? today : data.log[k] ?? 0 } })
  const top = Math.max(data.goal, ...days.map(d => d.min)), week = days.reduce((a, d) => a + d.min, 0)
  const fastest = (from: number) => Math.max(0, ...Array.from({ length: 7 }, (_, i) => data.tempos[dayKey(day(from + i))] ?? 0))
  const now = fastest(0), before = fastest(-7), gain = now && before ? now - before : null
  const left = data.routine.filter(r => timer.spent(r.id) < r.min * 60)
  return (
    <section className="page split">
      <div className="col">
      <div className="card"><strong>Daily Goal: {data.goal}m</strong><div className="today"><Ring size={96} value={today / data.goal}>{null}</Ring><div><b className="done">{Math.floor(today)}m</b><small>/ {data.goal}m ({Math.round((today / data.goal) * 100)}%)</small><small>Streak: <em>{n} {n === 1 ? 'Day' : 'Days'}{n > 0 && ' 🔥'}</em></small></div></div></div>
      <div className="card"><div className="between"><strong>Today’s Routine</strong><button className="quiet" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button></div>
        <ol className="routine">{data.routine.map(r => {
          const secs = timer.spent(r.id), full = secs >= r.min * 60, on = timer.on && timer.item === r.id
          return <li key={r.id} className={full ? 'full' : on ? 'on' : ''}>
            {edit ? <div className="stepper"><span>{r.name}</span><button aria-label={`${r.name}: less`} disabled={r.min <= 1} onClick={() => set(d => ({ routine: d.routine.map(x => (x.id === r.id ? { ...x, min: Math.max(1, x.min - (x.min > 5 ? 5 : 1)) } : x)) }))}>−</button><output>{r.min}m</output><button aria-label={`${r.name}: more`} onClick={() => set(d => ({ routine: d.routine.map(x => (x.id === r.id ? { ...x, min: Math.min(120, x.min + (x.min >= 5 ? 5 : 1)) } : x)) }))}>+</button><Delete what={r.name} onDelete={() => set(d => ({ routine: d.routine.filter(x => x.id !== r.id) }))} /></div>
              : <button onClick={() => timer.start(r.id)} aria-label={`${r.name}, ${r.min} minutes, ${full ? 'completed' : on ? 'in progress' : 'start'}`}><i>{full && '✓'}</i><span><b>{r.name} - {r.min}m</b><small>{full ? 'Completed' : on ? 'In Progress' : secs > 5 ? `${clock(secs)} done` : 'Tap to start'}</small></span>{on && !full && <time>{clock(Math.max(0, r.min * 60 - secs))}</time>}</button>}</li>
        })}</ol>
        {edit && <form className="saveas" onSubmit={e => { e.preventDefault(); if (name.trim()) { set(d => ({ routine: [...d.routine, { id: newId(), name: name.trim().slice(0, 60), min: 10 }] })); setName('') } }}><input aria-label="New routine item" placeholder="Add something to practice" value={name} maxLength={60} onChange={e => setName(e.target.value)} /><button disabled={!name.trim()}>Add</button></form>}
        {edit && <Stepper label="Daily goal" unit="m" value={data.goal} min={5} max={240} step={5} onChange={goal => set({ goal })} />}</div>
      </div>
      <div className="col">
      <div className="card"><div className="between"><strong>Practice History</strong><small><b>{(week / 60).toFixed(1)}h</b> this week</small></div>
        <div className="week">{days.map(d => <div key={d.k} className={d.min ? '' : 'none'}><b>{Math.round(d.min) || ''}</b><i style={{ height: `${(d.min / top) * 96}px` }} /><span>{d.name}</span></div>)}</div></div>
      <div className="card between"><small>BPM progression: <b>{gain === null ? (now ? `${now} bpm` : 'none yet') : `${gain > 0 ? '+' : ''}${gain} bpm`}</b></small><small>Focus areas: <b>{left.length} {left.length === 1 ? 'item' : 'items'}</b></small></div>
      </div>
      <div className="dock"><button className={timer.on ? 'big live' : 'big'} onClick={timer.toggle}><Icon d={timer.on ? STOP : PLAY} />{timer.on ? `Stop Session ${clock(timer.secs)}` : 'Start Session'}</button></div>
    </section>
  )
}

export function Exercises() {
  const { open: asked } = useStore()
  const [open, setOpen] = useState(EXERCISES.some(e => e.id === asked) ? asked : EXERCISES[0].id)
  return <section className="page">{EXERCISES.map(e => <div key={e.id} className="ex"><button className="rowmain" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? '' : e.id)}><strong>{e.name}</strong><span>{e.bpm} bpm to start</span></button>{open === e.id && <Player ex={e} />}</div>)}<p className="hint">Tabs are for a 4-string bass in standard tuning. On a 5-string, start from your E string.</p></section>
}

const SIGN: Record<Mark, string> = { right: '✓', early: '‹', late: '›', wrong: '×', missed: '–' }

/** Column of a note in a row of tab: the string name, bar lines and two-digit frets all take space. */
const column = (part: Exercise['notes'], i: number) => 2 + part.slice(0, i).reduce((w, n, k) => w + (n && n[1] > 9 ? 3 : 2) + ((k + 1) % 8 === 0 ? 1 : 0), 0)

function Player({ ex }: { ex: Exercise }) {
  const { data, set } = useStore()
  const [bpm, setBpm] = useState(ex.bpm)
  const [note, setNote] = useState(true)
  const [score, setScore] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(-1)
  const [marks, setMarks] = useState<(Judged | null)[]>([])
  const [done, setDone] = useState(false)
  const [status, setStatus] = useState<'' | 'mic' | 'timing'>('')
  const [error, setError] = useState('')
  const [rough, setRough] = useState(false)
  const live = useRef({ bpm, note })
  live.current = { bpm, note }
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  const ear = useRef<{ mic: Mic; cap: Capture; bars: number[]; tempo: number; next: number; all: (Judged | null)[] } | null>(null)
  const alive = useRef(true)
  useWakeLock(playing)
  const stop = useRef(() => { run.current?.stop(); run.current = null; ear.current?.cap.close(); ear.current?.mic.close(); ear.current = null; if (alive.current) { setPlaying(false); setAt(-1) } }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); release(stop) } }, [stop])
  const bars = ex.notes.length / 8

  const begin = () => {
    set(d => ({ tempos: { ...d.tempos, [dayKey()]: Math.max(d.tempos[dayKey()] ?? 0, bpm) } }))
    const out = channel()
    const r = startSteps(() => live.current.bpm, (bar, s, t0) => {
      const b = run.current?.tempo() ?? live.current.bpm, t = t0 + (s * 15) / b
      const e = ear.current
      if (e && bar > bars) return
      if (e && bar > 0 && s === 0) { e.bars[bar - 1] = t0; e.tempo = b }
      if (s % 4 === 0) drum(bar === 0 ? 'clap' : 'hat', t, out)
      if (bar === 0 || s % 2 || !live.current.note) return
      const n = ex.notes[((bar - 1) % bars) * 8 + s / 2]
      if (n) bass(28 + n[0] * 5 + n[1], t, 27 / b, out)
    }, ear.current ? 'keep' : 'playback')
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  const timing = async () => {
    setError(''); takeOver(stop); stop(); setStatus('timing')
    const r = await checkTiming()
    if (!alive.current) return false
    setStatus('')
    if ('problem' in r) { setError(r.problem); return false }
    set({ delay: r.ms }); setRough(false)
    return true
  }
  const toggle = async () => {
    if (playing) return stop()
    takeOver(stop); setError(''); setMarks([]); setDone(false)
    if (!score) return begin()
    if (data.delay === null && !rough && !(await timing())) return
    setStatus('mic')
    try {
      const mic = await openMic(), cap = await capture(mic)
      if (!alive.current) { cap.close(); mic.close(); return }
      ear.current = { mic, cap, bars: [], tempo: bpm, next: 0, all: ex.notes.map(() => null) }
      setStatus(''); begin()
    } catch (e) { setStatus(''); setError(micProblem(e)); stop() }
  }
  useFrame(playing, () => {
    const p = run.current?.at()
    if (p) { const i = p.bar === 0 || (ear.current && p.bar > bars) ? -1 : ((p.bar - 1) % bars) * 8 + (p.step >> 1); if (i !== at) setAt(i) }
    const e = ear.current
    if (!e) return
    const t0 = e.bars[e.next], len = 240 / e.tempo, delay = (data.delay ?? 120) / 1000
    if (t0 === undefined || e.cap.until() < t0 + len + delay + 0.4) return
    // One bar has been played: listen back to it and mark each note.
    const from = t0 - 0.4, heard = findNotes(e.cap.read(from, t0 + len + delay + 0.4), e.cap.rate, data.a4).map(h => ({ ...h, start: h.start + from, end: h.end + from }))
    const idx = Array.from({ length: 8 }, (_, k) => e.next * 8 + k).filter(k => ex.notes[k])
    judge(idx.map(k => ({ time: t0 + ((k % 8) * len) / 8, midi: 28 + ex.notes[k]![0] * 5 + ex.notes[k]![1] })), heard, delay).forEach((m, k) => { e.all[idx[k]] = m })
    e.cap.drop(t0 + len - 0.5); e.next++
    setMarks([...e.all])
    if (e.next === bars) {
      const pts = percent(e.all.filter(m => m !== null)), id = 'score-' + ex.id
      if (pts > (data.best[id] ?? 0)) set(d => ({ best: { ...d.best, [id]: pts } }))
      stop(); release(stop); setDone(true)
    }
  })
  const judged = marks.filter(m => m !== null), count = (m: Mark) => judged.filter(x => x.mark === m).length
  const timed = judged.filter(m => m.mark === 'right' || m.mark === 'early' || m.mark === 'late')
  const lean = timed.length ? Math.round(timed.reduce((s, m) => s + m.ms, 0) / timed.length) : 0
  const best = data.best['score-' + ex.id]
  return (
    <div className="inset">
      <p>{ex.goal}</p>
      {Array.from({ length: Math.ceil(bars / 2) }, (_, k) => {
        const part = ex.notes.slice(k * 16, k * 16 + 16), here = at >= k * 16 && at < k * 16 + 16 ? at - k * 16 : -1
        return <div className="tabbox" key={k}><div className="tab"><pre>{tab(part)}</pre>{here >= 0 && <i style={{ left: `${column(part, here)}ch` }} />}
          {marks.length > 0 && <div className="marks">{part.map((_, n) => { const m = marks[k * 16 + n]; return m && <b key={n} className={m.mark === 'right' ? '' : 'off'} style={{ left: `${column(part, n)}ch` }}><span aria-hidden="true">{SIGN[m.mark]}</span><em>{`Note ${k * 16 + n + 1}: ${m.mark}`}</em></b> })}</div>}</div></div>
      })}
      {marks.length > 0 && <p className="hint">✓ right, ‹ early, › late, × wrong note, – missed</p>}
      {done && <div className="found" role="status"><span>Your score at {bpm} bpm</span><strong>{percent(judged)}%</strong>
        <p>{count('right')} right, {count('early')} early, {count('late')} late, {count('wrong')} wrong, {count('missed')} missed.{timed.length > 3 && Math.abs(lean) > 15 ? ` You play about ${Math.abs(lean)} ms ${lean < 0 ? 'ahead of' : 'behind'} the beat.` : ''}</p>
        <p>{count('missed') > judged.length / 2 ? 'Many notes were not heard. Move the phone closer or turn your amp up.' : `Best: ${Math.max(best ?? 0, percent(judged))}%.`}</p></div>}
      <Toggle label="Score me with the microphone" on={score} onChange={v => { if (playing) stop(); setScore(v); setNote(!v); setMarks([]); setDone(false); setError('') }} />
      {score && <p className="hint">Play one pass on your bass after the count-in.{best ? ` Best so far: ${best}%.` : ''} {data.delay === null ? 'The first time, the app plays a few clicks to learn your phone’s sound delay. Keep it out loud and quiet around you.' : `Sound delay: ${data.delay} ms.`}</p>}
      {score && data.delay !== null && !playing && <button className="quiet" disabled={!!status} onClick={() => void timing()}>{status === 'timing' ? 'Listening to the clicks…' : 'Check the sound delay again'}</button>}
      {error && <p className="error" role="alert">{error}</p>}
      {error && score && data.delay === null && !rough && <button className="quiet" onClick={() => { setRough(true); setError('') }}>Skip it and use a rough guess</button>}
      <Stepper label="Tempo" unit=" bpm" value={bpm} min={40} max={200} step={5} onChange={v => { if (!ear.current) setBpm(v) }} />
      <Toggle label={score ? 'Hear the bass notes (headphones only)' : 'Hear the bass notes'} on={note} onChange={setNote} />
      <button className={playing ? 'big live' : 'big'} disabled={!!status} onClick={() => void toggle()}>{playing ? 'Stop' : status === 'timing' ? 'Listening to the clicks…' : status === 'mic' ? 'Opening microphone…' : score ? (done ? 'Try again' : 'Start and score me') : 'Play along'}</button>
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
