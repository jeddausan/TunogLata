import { useEffect, useRef, useState } from 'react'
import { audio, audioMode, playClick } from '../lib/audio'
import { snap, type Grid } from '../lib/beats'
import { TapTempo } from '../lib/rhythm'
import { SECTIONS, markName, nextSpeed, sectionEnd, type Mark } from '../lib/drill'
import { Seg, Stepper, Toggle, clock, useStore } from './kit'

interface Player {
  /** Where this song's marks are kept. */
  id: string
  time: number
  length: number
  ready: boolean
  /** Speeds the player can do, in percent. */
  speeds: number[]
  speed: number
  setSpeed: (percent: number) => void
  seek: (t: number) => void
  start: () => void
  halt: () => void
  /** Phones only let a player start later by itself if it was started by a tap once. */
  unlock?: () => void
  grid?: Grid | null
  /** Tempo of the song when it was found in the recording. */
  bpm?: number
}

/** Loop, sections, trainer and count-in, the same for files and videos. */
export function useDrill(p: Player) {
  const { data, set } = useStore()
  const { train } = data, saved = data.drills[p.id], marks = saved?.marks ?? [], bpm = p.bpm || saved?.bpm || 100
  const [a, setA] = useState<number | null>(null)
  const [z, setZ] = useState<number | null>(null)
  const [loop, setLoop] = useState(true)
  const [mark, setMark] = useState<number | null>(null)
  const [trainer, setTrainer] = useState(false)
  const [rounds, setRounds] = useState(0)
  const [count, setCount] = useState(0)
  const stopCount = useRef<(() => void) | null>(null)
  const wrapped = useRef(0)
  const tapper = useRef(new TapTempo())
  const now = useRef(p); now.current = p
  useEffect(() => { setA(null); setZ(null); setMark(null); setTrainer(false); setRounds(0); return () => stopCount.current?.() }, [p.id])

  const keep = (change: Partial<{ marks: Mark[]; bpm: number }>) => set(d => {
    const { [p.id]: old, ...rest } = d.drills
    // The newest 200 songs are kept.
    return { drills: Object.fromEntries([...Object.entries(rest).slice(-199), [p.id, { marks: old?.marks ?? [], bpm: old?.bpm ?? 0, ...change }]]) }
  })
  const tune = (change: Partial<typeof train>) => set(d => ({ train: { ...d.train, ...change } }))
  const looped = a !== null && z !== null

  const cancel = () => { stopCount.current?.(); stopCount.current = null; setCount(0) }
  const countIn = (speed: number) => {
    cancel(); audioMode('playback')
    const c = audio(), out = c.createGain(), beat = 60 / ((bpm * speed) / 100), t0 = c.currentTime + 0.12
    out.connect(c.destination)
    for (let i = 0; i < 4; i++) playClick(c, out, { time: t0 + i * beat, level: i ? 1 : 2, sub: 0, silent: false }, 'click')
    setCount(4)
    const timers = [1, 2, 3].map(i => setTimeout(() => setCount(4 - i), (0.12 + i * beat) * 1000))
    timers.push(setTimeout(() => { stopCount.current = null; setCount(0); now.current.start(); setTimeout(() => out.disconnect(), 200) }, (0.12 + 4 * beat) * 1000))
    stopCount.current = () => { timers.forEach(clearTimeout); out.disconnect() }
  }
  /** Play was tapped. */
  const begin = () => {
    if (loop && looped && (p.time < a - 0.05 || p.time >= z)) p.seek(a)
    if (train.count === 'off') return p.start()
    p.unlock?.(); countIn(p.speed)
  }
  /** Called all the time while the song plays. */
  const tick = (t: number) => {
    if (!loop || a === null || z === null) return
    if (t < z) { wrapped.current = 0; return }
    // A video can report the old position for a moment after it jumps back.
    if (wrapped.current && performance.now() - wrapped.current < 1500) return
    const again = wrapped.current > 0
    wrapped.current = performance.now()
    let speed = p.speed
    if (trainer && !again) { speed = nextSpeed(p.speed, train.step, train.to, p.speeds); setRounds(n => n + 1); if (speed !== p.speed) p.setSpeed(speed) }
    if (train.count === 'every') { p.halt(); p.seek(a); countIn(speed) } else p.seek(a)
  }

  const clear = () => { setA(null); setZ(null); setMark(null); setTrainer(false) }
  const addMark = (name: string) => {
    const t = Math.round(snap(p.time, p.grid ?? null) * 100) / 100
    keep({ marks: [...marks.filter(m => Math.abs(m.t - t) > 0.3), { t, name: markName(name, marks) }].sort((x, y) => x.t - y.t).slice(0, 40) })
  }
  const play = (i: number) => { const m = marks[i]; setMark(m.t); setA(m.t); setZ(sectionEnd(marks, i, p.length)); setLoop(true); setRounds(0); wrapped.current = 0; p.seek(m.t) }
  /** Move the start of the loop, and of its section, by a tenth of a second. */
  const nudge = (by: number) => {
    if (a === null) return
    const t = Math.round(Math.max(0, Math.min((z ?? p.length) - 0.5, a + by)) * 100) / 100
    if (mark !== null) { keep({ marks: marks.map(m => (m.t === mark ? { ...m, t } : m)) }); setMark(t) }
    setA(t); p.seek(t)
  }
  const train2 = (on: boolean) => { setTrainer(on); setRounds(0); if (on) { p.setSpeed(nearest(train.from, p.speeds)); p.seek(a!) } }
  const nearest = (v: number, list: number[]) => list.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b))
  const low = p.speeds[0], high = p.speeds[p.speeds.length - 1], gap = p.speeds[1] - p.speeds[0]
  const from = nearest(train.from, p.speeds), to = nearest(train.to, p.speeds)

  const band = a !== null && p.length > 0 && <i style={{ left: `${(a / p.length) * 100}%`, width: `${(((z ?? p.length) - a) / p.length) * 100}%` }} />
  const ui = <>
    <h2>Loop a section</h2>
    <div className="btns three"><button disabled={!p.ready} aria-pressed={a !== null} onClick={() => { setA(p.time); setMark(null); if (z !== null && z <= p.time) setZ(null) }}>Start{a !== null ? ` ${clock(a)}` : ' here'}</button><button aria-pressed={z !== null} disabled={a === null || (z === null && p.time <= a + 0.3)} onClick={() => { if (p.time > a! + 0.3) { setZ(p.time); setMark(null); setLoop(true) } }}>End{z !== null ? ` ${clock(z)}` : ' here'}</button><button disabled={a === null} onClick={clear}>Clear</button></div>
    {looped && <>
      <div className="stepper"><span>Fine-tune the start</span><button aria-label="Start a little earlier" onClick={() => nudge(-0.1)}>−</button><output>{a.toFixed(1)} s</output><button aria-label="Start a little later" onClick={() => nudge(0.1)}>+</button></div>
      <Toggle label="Repeat the loop" on={loop} onChange={setLoop} />
      <Toggle label="Speed up as it repeats" on={trainer} onChange={train2} />
      {trainer && <div className="inset">
        <Stepper label="Start at" unit="%" value={from} min={low} max={to} step={gap} onChange={v => { tune({ from: v }); if (!rounds) p.setSpeed(v) }} />
        {p.speeds.length > 6 && <Stepper label="Add each time" unit="%" value={train.step} min={gap} max={20} step={gap} onChange={v => tune({ step: v })} />}
        <Stepper label="Stop at" unit="%" value={to} min={from} max={high} step={gap} onChange={v => tune({ to: v })} />
        <p className="hint" role="status">{p.speed >= to ? `Full target speed, ${to}%.` : `Now at ${p.speed}%. ${rounds ? `Repeated ${rounds} ${rounds === 1 ? 'time' : 'times'}.` : 'It gets faster after each repeat.'}`}</p>
      </div>}
    </>}
    <h2>Song sections</h2>
    <p className="hint">While the song plays, tap a name when that part starts. Tap a saved section to loop it.</p>
    <div className="chips">{SECTIONS.map(s => <button key={s} disabled={!p.ready} aria-label={`${s} starts here`} onClick={() => addMark(s)}>{s}</button>)}</div>
    {marks.map((m, i) => <div className="row" key={m.t}><button className="rowmain" aria-pressed={m.t === mark} disabled={!p.ready} onClick={() => play(i)}><strong>{m.name}</strong><span>{clock(m.t)} to {clock(sectionEnd(marks, i, p.length))}</span></button><button className="quiet" aria-label={`Remove ${m.name}`} onClick={() => { keep({ marks: marks.filter(x => x !== m) }); if (mark === m.t) clear() }}>Remove</button></div>)}
    <h2>Count-in</h2>
    <Seg label="Count-in" value={train.count} options={[{ id: 'off', name: 'Off' }, { id: 'start', name: 'At the start' }, { id: 'every', name: 'Every repeat' }]} onChange={v => tune({ count: v })} />
    {train.count !== 'off' && (p.bpm ? <p className="hint">Four clicks at the song’s own tempo, {p.bpm} bpm.</p> : <>
      <Stepper label="Tempo of the song" value={bpm} min={40} max={240} onChange={v => keep({ bpm: v })} />
      <button onPointerDown={() => { const b = tapper.current.tap(performance.now()); if (b) keep({ bpm: Math.max(40, Math.min(240, Math.round(b))) }) }}>Tap the tempo</button>
    </>)}
  </>
  return { a, z, looped, count, begin, cancel, tick, band, ui }
}
