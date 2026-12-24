import { useRef, useState } from 'react'
import { MAX_BPM, METERS, MIN_BPM, SUBDIVISIONS, TapTempo, clampBpm, type Click, type Level, type MetroConfig } from '../lib/rhythm'
import { newId } from '../lib/store'
import { Delete, SaveAs, Seg, Stepper, Toggle, useFrame, useStore } from './kit'

export interface MetroControl { playing: boolean; toggle: () => void; now: () => Click | null }

export function Metronome({ ctl }: { ctl: MetroControl }) {
  const { data, set, say } = useStore()
  const m = data.metro
  const change = (c: Partial<MetroConfig>) => set(d => ({ metro: { ...d.metro, ...c } }))
  const [click, setClick] = useState<Click | null>(null)
  const tap = useRef(new TapTempo())
  useFrame(ctl.playing, () => { const c = ctl.now(); if (c && (c.time !== click?.time)) setClick(c) })
  const live = ctl.playing ? click : null
  const eighths = /\/8$/.test(m.meter)
  const setBeats = (beats: Level[]) => change({ beats, meter: METERS.find(x => x.name === m.meter && x.beats.length === beats.length)?.name ?? 'custom' })

  return (
    <section className="page metro">
      <div className="tempo">
        <button aria-label="Slower" onClick={() => change({ bpm: clampBpm(m.bpm - 1) })}>−</button>
        <div><output className="bpm">{m.bpm}</output><span>{eighths ? 'eighth notes per minute' : 'beats per minute'}</span></div>
        <button aria-label="Faster" onClick={() => change({ bpm: clampBpm(m.bpm + 1) })}>+</button>
      </div>
      <input type="range" aria-label="Tempo" min={MIN_BPM} max={MAX_BPM} value={m.bpm} onChange={e => change({ bpm: Number(e.target.value) })} />
      <div className={'beats new' + (live?.silent ? ' hush' : '')} style={{ gridTemplateColumns: `repeat(${m.beats.length > 8 ? Math.ceil(m.beats.length / 2) : m.beats.length}, 1fr)` }}>
        {m.beats.map((b, i) => (
          <button key={i} className={`lv${b}` + (live?.beat === i ? ' hit' : '')} aria-label={`Beat ${i + 1}: ${['off', 'normal', 'accent'][b]}`}
            onClick={() => setBeats(m.beats.map((x, k) => (k === i ? (((x + 2) % 3) as Level) : x)))}><i /><span>{i + 1}</span></button>
        ))}
      </div>
      <p className="hint">{live?.silent ? 'Silent bar: keep counting' : 'Tap a beat to change it: accent, normal or off.'}</p>
      <div className="dock">
        <button className={ctl.playing ? 'big live' : 'big'} onClick={ctl.toggle}>{ctl.playing ? 'Stop' : 'Start'}</button>
        <button className="big alt" onPointerDown={() => { const b = tap.current.tap(performance.now()); if (b) change({ bpm: b }) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { const b = tap.current.tap(performance.now()); if (b) change({ bpm: b }) } }}>Tap tempo</button>
      </div>
      <h2>Time signature</h2>
      <div className="chips">{METERS.map(x => <button key={x.name} aria-pressed={m.meter === x.name} onClick={() => change({ meter: x.name, beats: x.beats })}>{x.name}</button>)}</div>
      <Stepper label="Beats in a bar" value={m.beats.length} min={1} max={16} onChange={n => setBeats(n > m.beats.length ? [...m.beats, 1] : m.beats.slice(0, n))} />
      <h2>Clicks per beat</h2>
      <Seg label="Clicks per beat" value={m.sub} options={SUBDIVISIONS} onChange={sub => change({ sub })} />
      <h2>Training</h2>
      <Toggle label="Speed trainer" on={m.trainer.on} onChange={on => change({ trainer: { ...m.trainer, on } })} />
      {m.trainer.on && <div className="inset">
        <Stepper label="Change by" unit=" bpm" value={m.trainer.step} min={1} max={20} onChange={step => change({ trainer: { ...m.trainer, step } })} />
        <Stepper label="Every" unit={m.trainer.everyBars === 1 ? ' bar' : ' bars'} value={m.trainer.everyBars} min={1} max={32} onChange={everyBars => change({ trainer: { ...m.trainer, everyBars } })} />
        <Stepper label="Until" unit=" bpm" value={m.trainer.target} step={5} min={MIN_BPM} max={MAX_BPM} onChange={target => change({ trainer: { ...m.trainer, target } })} />
        <p className="hint">Tempo goes back to where you started when you stop.</p>
      </div>}
      <Toggle label="Silent bars" on={m.silent.on} onChange={on => change({ silent: { ...m.silent, on } })} />
      {m.silent.on && <div className="inset">
        <Stepper label="Play" unit={m.silent.play === 1 ? ' bar' : ' bars'} value={m.silent.play} min={1} max={16} onChange={play => change({ silent: { ...m.silent, play } })} />
        <Stepper label="Then silent for" unit={m.silent.mute === 1 ? ' bar' : ' bars'} value={m.silent.mute} min={1} max={16} onChange={mute => change({ silent: { ...m.silent, mute } })} />
      </div>}
      <label className="slide new"><span>Volume</span><input type="range" min={0} max={100} value={Math.round(m.volume * 100)} onChange={e => change({ volume: Number(e.target.value) / 100 })} /></label>
      <h2>Saved settings</h2>
      {data.presets.map(p => <div className="row" key={p.id}><button className="rowmain" onClick={() => { set({ metro: p.config }); say(`Loaded ${p.name}`) }}><strong>{p.name}</strong><span>{p.config.bpm} bpm, {p.config.meter === 'custom' ? `${p.config.beats.length} beats` : p.config.meter}</span></button><Delete what={p.name} onDelete={() => set(d => ({ presets: d.presets.filter(x => x.id !== p.id) }))} /></div>)}
      <SaveAs label="Name these settings" onSave={name => set(d => ({ presets: [...d.presets, { id: newId(), name, config: d.metro }] }))} />
    </section>
  )
}
