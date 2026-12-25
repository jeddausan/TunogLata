import { useEffect, useRef, useState } from 'react'
import { audio, playClick, release, startSteps, takeOver } from '../lib/audio'
import { bass, channel, drum, mix, pluck } from '../lib/synth'
import { ROWS, STYLES, bassRoot, emptyGroove, stepTime, type Groove as G, type Row } from '../lib/styles'
import { DEGREES } from '../lib/theory'
import { NOTE_NAMES } from '../lib/music'
import { spell } from '../lib/harmony'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, Icon, PLAY, Pick, SaveAs, Seg, Slider, Stepper, Toggle, useFrame, useStore, useUndo, useWide } from './kit'

const name = (n: number) => (n === 12 ? 'Oct' : DEGREES[n])
const ICONS: Record<Row | 'bass', string> = {
  kick: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM5 19l-2 2M19 19l2 2', snare: 'M4 8c0-2 3.600-3 8-3s8 1 8 3-3.600 3-8 3-8-1-8-3zM4 8v7c0 2 3.600 3 8 3s8-1 8-3V8M8 11v6M12 11.500v6M16 11v6',
  hat: 'M3 11c3-3 15-3 18 0M3 14c3 3 15 3 18 0M12 5v4M12 16v5', open: 'M3 9c3-3 15-3 18 0M3 15c3 3 15 3 18 0M12 3v4M12 17v4', clap: 'M5 11h14v3H5zM7 8V5M12 8V4M17 8V5M7 14v5M12 14v6M17 14v5', bass: 'M4 20l7-7M11 9l4 4M15 3l6 6-6 6-6-6zM5 15a3 3 0 1 0 4 4',
}
const PADS: { row: Row; name: string }[] = [{ row: 'kick', name: 'Kick' }, { row: 'snare', name: 'Snare' }, { row: 'hat', name: 'Hi-Hat' }, { row: 'clap', name: 'Perc' }]
const fit = <T,>(a: T[], n: number): T[] => (a.length >= n ? a.slice(0, n) : [...a, ...a].slice(0, n))

export function Groove() {
  const { data, set, say } = useStore(), undoable = useUndo()
  const g = data.groove
  const [playing, setPlaying] = useState(false)
  const [rec, setRec] = useState(false)
  const [loop, setLoop] = useState(true)
  const [click, setClick] = useState(false)
  const [step, setStep] = useState(-1)
  const [brush, setBrush] = useState(0)
  const wide = useWide(), per = wide ? 16 : 8
  const [start, setFrom] = useState(0), from = start - (start % per)
  const [hit, setHit] = useState<Row | null>(null)
  const now = useRef({ g, loop, click, rec, sound: data.metro.sound })
  now.current = { g, loop, click, rec, sound: data.metro.sound }
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  // A pad you just played is written into the pattern; do not play it twice on the same pass.
  const fresh = useRef(new Set<string>())
  useWakeLock(playing)
  const stop = useRef(() => { run.current?.stop(); run.current = null; setPlaying(false); setRec(false); setStep(-1) }).current
  useEffect(() => () => { stop(); release(stop) }, [stop])
  const tempo = () => run.current?.tempo() ?? now.current.g.bpm
  const play = () => {
    if (playing) return
    takeOver(stop)
    const out = channel()
    const r = startSteps(() => now.current.g.bpm, (bar, s, t0) => {
      const { g: { data: d, root }, loop, click, sound } = now.current, bpm = tempo(), bars = d.steps / 16, i = (bar % bars) * 16 + s
      if (!loop && bar >= bars) return
      const t = t0 + stepTime(s, bpm, d.swing, d.amount)
      if (click && s % 4 === 0) playClick(audio(), out, { time: t0 + (s * 15) / bpm, level: s ? 1 : 2, sub: 0, silent: false }, sound)
      for (const row of ROWS) if (d.drums[row.id][i] && !fresh.current.delete(`${row.id}${i}`)) drum(row.id, t, out)
      const n = d.bass[i]
      if (n !== null) {
        let hold = 1
        while (i + hold < d.steps && d.bass[i + hold] === null && hold < 6) hold++
        bass(bassRoot(root) + n, t, (hold * 15) / bpm * 0.92, out, 1, d.slap && n >= 10)
      }
    })
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  useFrame(playing, () => { const a = run.current?.at(); if (!a) return; const bars = g.data.steps / 16; if (!loop && a.bar >= bars) return stop(); const i = (a.bar % bars) * 16 + a.step; if (i !== step) setStep(i) })

  const edit = (c: Partial<G>) => set(d => ({ groove: { ...d.groove, data: { ...d.groove.data, ...c } } }))
  const flip = (row: Row, i: number) => { const on = !g.data.drums[row][i]; if (on && !playing) drum(row, audio().currentTime + 0.02, mix()); edit({ drums: { ...g.data.drums, [row]: g.data.drums[row].map((x, k) => (k === i ? on : x)) } }) }
  const paint = (i: number) => { const v = g.data.bass[i] === brush ? null : brush; if (v !== null && !playing) pluck(bassRoot(g.root) + v, 0.4); edit({ bass: g.data.bass.map((x, k) => (k === i ? v : x)) }) }
  const pad = (row: Row) => {
    drum(row, audio().currentTime, mix()); setHit(row); setTimeout(() => setHit(h => (h === row ? null : h)), 120)
    if (!rec || !run.current) return
    const n = run.current.nearest(), len = g.data.steps, i = ((n % len) + len) % len
    set(d => { if (d.groove.data.drums[row][i]) return {}; fresh.current.add(`${row}${i}`); return { groove: { ...d.groove, data: { ...d.groove.data, drums: { ...d.groove.data.drums, [row]: d.groove.data.drums[row].map((x, k) => k === i || x) } } } } })
  }
  const steps = (n: 16 | 32) => { edit({ steps: n, bass: fit(g.data.bass, n), drums: Object.fromEntries(ROWS.map(r => [r.id, fit(g.data.drums[r.id], n)])) as G['drums'] }); if (from >= n) setFrom(0) }
  const same = JSON.stringify(g.data), style = STYLES.find(x => JSON.stringify(x.groove) === same), saved = data.grooves.find(x => JSON.stringify(x.data) === same)
  const cells = Array.from({ length: per }, (_, k) => from + k)

  return (
    <section className="page wide">
      <div className="block"><small>Beat Sequencer</small><strong className="patname">{saved?.name ?? style?.name ?? 'My own groove'}</strong><small>{g.bpm} BPM, 4/4, {g.data.steps} steps</small>
        <label className="pick"><span>Start from a style</span><select value={style?.id ?? 'own'} onChange={e => { const st = STYLES.find(x => x.id === e.target.value); if (st) { set(d => ({ groove: { ...d.groove, bpm: st.bpm, data: st.groove } })); setFrom(0) } }}>{!style && <option value="own">My own groove</option>}{STYLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
      <div className="seqhead"><Slider label="Swing" unit="%" step={5} value={Math.round(g.data.amount * 100)} onChange={v => edit({ amount: v / 100, swing: v ? g.data.swing || 16 : g.data.swing })} />
        <div><small>Pattern Length</small><Seg label="Pattern Length" value={g.data.steps} options={[{ id: 16, name: '16' }, { id: 32, name: '32' }]} onChange={n => steps(n as 16 | 32)} /></div>
        <div><small>Clear</small><button className="round" aria-label="Clear the pattern" onClick={() => { const e = emptyGroove(); void undoable('Pattern cleared', () => edit({ ...e, steps: g.data.steps, swing: g.data.swing, amount: g.data.amount, bass: fit(e.bass, g.data.steps), drums: Object.fromEntries(ROWS.map(r => [r.id, fit(e.drums[r.id], g.data.steps)])) as G['drums'] })) }}>✕</button></div></div>
      {g.data.steps > per && <Seg label="Part of the pattern" value={from} options={Array.from({ length: g.data.steps / per }, (_, i) => ({ id: i * per, name: g.data.steps / per > 2 ? `${i * per + 1}–${i * per + per}` : `Steps ${i * per + 1} to ${i * per + per}` }))} onChange={setFrom} />}
      <div className="grid">
        {ROWS.map(r => <div className={`gridrow ${r.id}`} key={r.id}><span>{r.name}</span>{cells.map(i =>
          <button key={i} className={(i % 4 ? '' : 'beat') + (step === i ? ' now' : '')} aria-pressed={g.data.drums[r.id][i]} aria-label={`${r.name}, step ${i + 1}`} onClick={() => flip(r.id, i)} />)}</div>)}
        <div className="gridrow bass"><span>Bass</span>{cells.map(i =>
          <button key={i} className={(i % 4 ? '' : 'beat') + (step === i ? ' now' : '')} aria-pressed={g.data.bass[i] !== null} aria-label={`Bass, step ${i + 1}: ${g.data.bass[i] === null ? 'empty' : name(g.data.bass[i]!)}`} onClick={() => paint(i)}>{g.data.bass[i] === null ? '' : name(g.data.bass[i]!)}</button>)}</div>
      </div>
      <h2>Live Finger Drumming</h2>
      <div className="pads">{PADS.map(q => <button key={q.row} className={`${q.row}${hit === q.row ? ' hit' : ''}`} onPointerDown={e => { e.preventDefault(); pad(q.row) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') pad(q.row) }}><Icon d={ICONS[q.row]} />{q.name}</button>)}</div>
      <p className="hint">{rec ? 'Recording: every pad you hit is added on the nearest step.' : 'Press the red button to record your pads into the pattern.'}</p>
      <h2>Bass note to place</h2>
      <div className="chips tight">{Array.from({ length: 13 }, (_, n) => <button key={n} aria-pressed={brush === n} onClick={() => { setBrush(n); if (!playing) pluck(bassRoot(g.root) + n, 0.5) }}>{name(n)}<small>{spell(g.root + n, { root: g.root, minor: [1, 3, 8, 10].includes(n) })}</small></button>)}</div>
      <Stepper start label="Tempo" unit=" bpm" value={g.bpm} min={40} max={240} step={2} onChange={bpm => set(d => ({ groove: { ...d.groove, bpm } }))} />
      <Pick label="Root note" value={g.root} onChange={v => set(d => ({ groove: { ...d.groove, root: Number(v) } }))}>{NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</Pick>
      <h2>Feel</h2>
      <Seg label="Swing on" value={g.data.swing === 8 ? 8 : 16} options={[{ id: 8, name: 'Swing 8ths' }, { id: 16, name: 'Swing 16ths' }]} onChange={v => edit({ swing: v as G['swing'] })} />
      <Toggle label="Slap high notes" on={g.data.slap} onChange={slap => edit({ slap })} />
      <h2>Saved grooves</h2>
      {data.grooves.map(x => <div className="row" key={x.id}><button className="rowmain" onClick={() => { set({ groove: { bpm: x.bpm, root: x.root, data: x.data } }); setFrom(0); say(`Loaded ${x.name}`) }}><strong>{x.name}</strong><span>{x.bpm} bpm in {NOTE_NAMES[x.root]}</span></button><Delete what={x.name} onDelete={() => set(d => ({ grooves: d.grooves.filter(y => y.id !== x.id) }))} /></div>)}
      <SaveAs label="Name this groove" onSave={name => set(d => ({ grooves: [...d.grooves, { id: newId(), name, ...d.groove }] }))} />
      <div className="dock transport2">
        <button className="play" aria-label="Play" disabled={playing} onClick={play}><Icon d={PLAY} /></button>
        <button className="round" aria-label="Pause" disabled={!playing} onClick={() => { stop(); release(stop) }}><Icon d="M8 6v12M16 6v12" /></button>
        <button className="round recdot" aria-label="Record pads" aria-pressed={rec} onClick={() => { if (!playing) play(); setRec(!rec) }}><i /></button>
        <span className="gap" />
        <button className="round" aria-label="Metronome click" aria-pressed={click} onClick={() => setClick(!click)}><Icon d="M9 3h6l4 18H5L9 3zM12 15l6-9M6.500 15h11" /></button>
        <button className="round" aria-label="Loop" aria-pressed={loop} onClick={() => setLoop(!loop)}><Icon d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3" /></button>
      </div>
    </section>
  )
}
