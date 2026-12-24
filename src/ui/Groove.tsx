import { useEffect, useRef, useState } from 'react'
import { release, startSteps, takeOver } from '../lib/audio'
import { bass, channel, drum, mix, pluck } from '../lib/synth'
import { ROWS, STYLES, bassRoot, emptyGroove, stepTime, type Groove as G, type Row } from '../lib/styles'
import { DEGREES } from '../lib/theory'
import { NOTE_NAMES } from '../lib/music'
import { spell } from '../lib/harmony'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { audio } from '../lib/audio'
import { Delete, Pick, SaveAs, Seg, Stepper, Toggle, useFrame, useStore } from './kit'

const name = (n: number) => (n === 12 ? 'Oct' : DEGREES[n])

export function Groove() {
  const { data, set, say } = useStore()
  const g = data.groove, now = useRef(g)
  now.current = g
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(-1)
  const [brush, setBrush] = useState(0)
  const [from, setFrom] = useState(0)
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  useWakeLock(playing)
  const stop = useRef(() => { run.current?.stop(); run.current = null; setPlaying(false); setStep(-1) }).current
  useEffect(() => () => { stop(); release(stop) }, [stop])
  // Shows the style in use until you change the pattern.
  const style = STYLES.find(x => JSON.stringify(x.groove) === JSON.stringify(g.data))?.id ?? 'own'
  const toggle = () => {
    if (playing) return stop()
    takeOver(stop)
    const out = channel()
    const r = startSteps(() => now.current.bpm, (_, s, bar) => {
      const { data: d, root } = now.current, bpm = r_tempo()
      const t = bar + stepTime(s, bpm, d.swing)
      for (const row of ROWS) if (d.drums[row.id][s]) drum(row.id, t, out)
      const n = d.bass[s]
      if (n !== null) {
        let hold = 1
        while (s + hold < 16 && d.bass[s + hold] === null && hold < 6) hold++
        bass(bassRoot(root) + n, t, (hold * 15) / bpm * 0.92, out, 1, d.slap && n >= 10)
      }
    })
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  // The first notes are scheduled while startSteps is still returning.
  const r_tempo = () => run.current?.tempo() ?? now.current.bpm
  useFrame(playing, () => { const a = run.current?.at(); if (a && a.step !== step) setStep(a.step) })

  const edit = (data: Partial<G>) => set(d => ({ groove: { ...d.groove, data: { ...d.groove.data, ...data } } }))
  const flip = (row: Row, i: number) => { const on = !g.data.drums[row][i]; if (on && !playing) drum(row, audio().currentTime + 0.02, mix()); edit({ drums: { ...g.data.drums, [row]: g.data.drums[row].map((x, k) => (k === i ? on : x)) } }) }
  const paint = (i: number) => { const v = g.data.bass[i] === brush ? null : brush; if (v !== null && !playing) pluck(bassRoot(g.root) + v, 0.4); edit({ bass: g.data.bass.map((x, k) => (k === i ? v : x)) }) }

  return (
    <section className="page">
      <Pick label="Start from a style" value={style} onChange={id => { const st = STYLES.find(x => x.id === id); if (st) set(d => ({ groove: { ...d.groove, bpm: st.bpm, data: st.groove } })) }}>
        {style === 'own' && <option value="own">My own groove</option>}
        {STYLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
      </Pick>
      <Seg start label="Part of the bar" value={from} options={[{ id: 0, name: 'Beats 1 and 2' }, { id: 8, name: 'Beats 3 and 4' }]} onChange={setFrom} />
        <div className="grid">
          {ROWS.map(r => <div className="gridrow" key={r.id}><span>{r.name}</span>{Array.from({ length: 8 }, (_, k) => from + k).map(i =>
            <button key={i} className={(i % 4 ? '' : 'beat') + (step === i ? ' now' : '')} aria-pressed={g.data.drums[r.id][i]} aria-label={`${r.name}, step ${i + 1}`} onClick={() => flip(r.id, i)} />)}</div>)}
          <div className="gridrow bass"><span>Bass</span>{Array.from({ length: 8 }, (_, k) => from + k).map(i =>
            <button key={i} className={(i % 4 ? '' : 'beat') + (step === i ? ' now' : '')} aria-pressed={g.data.bass[i] !== null} aria-label={`Bass, step ${i + 1}: ${g.data.bass[i] === null ? 'empty' : name(g.data.bass[i]!)}`} onClick={() => paint(i)}>{g.data.bass[i] === null ? '' : name(g.data.bass[i]!)}</button>)}</div>
        </div>
      <h2>Bass note to place</h2>
      <div className="chips tight">{Array.from({ length: 13 }, (_, n) => <button key={n} aria-pressed={brush === n} onClick={() => { setBrush(n); if (!playing) pluck(bassRoot(g.root) + n, 0.5) }}>{name(n)}<small>{spell(g.root + n, { root: g.root, minor: [1, 3, 8, 10].includes(n) })}</small></button>)}</div>
      <div className="dock"><button className={playing ? 'big live' : 'big'} onClick={toggle}>{playing ? 'Stop' : 'Play groove'}</button></div>
      <Stepper start label="Tempo" unit=" bpm" value={g.bpm} min={40} max={240} step={2} onChange={bpm => set(d => ({ groove: { ...d.groove, bpm } }))} />
      <Pick label="Root note" value={g.root} onChange={v => set(d => ({ groove: { ...d.groove, root: Number(v) } }))}>{NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</Pick>
      <h2>Feel</h2>
      <Seg label="Swing" value={g.data.swing} options={[{ id: 0, name: 'Straight' }, { id: 8, name: 'Swing 8ths' }, { id: 16, name: 'Swing 16ths' }]} onChange={v => edit({ swing: v as G['swing'] })} />
      <Toggle label="Slap high notes" on={g.data.slap} onChange={slap => edit({ slap })} />
      <h2>Saved grooves</h2>
      {data.grooves.map(x => <div className="row" key={x.id}><button className="rowmain" onClick={() => { set({ groove: { bpm: x.bpm, root: x.root, data: x.data } }); say(`Loaded ${x.name}`) }}><strong>{x.name}</strong><span>{x.bpm} bpm in {NOTE_NAMES[x.root]}</span></button><Delete what={x.name} onDelete={() => set(d => ({ grooves: d.grooves.filter(y => y.id !== x.id) }))} /></div>)}
      <SaveAs label="Name this groove" onSave={name => set(d => ({ grooves: [...d.grooves, { id: newId(), name, ...d.groove }] }))} />
      <Delete label="Clear the grid" what="" onDelete={() => edit(emptyGroove())} />
    </section>
  )
}
