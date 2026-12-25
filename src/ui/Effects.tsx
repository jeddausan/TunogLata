import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BANDS, FX_PRESETS, NOTE_LENGTHS, meters, output, type Fx, type NoteLength, type Space } from '../lib/fx'
import { audio, micProblem, release, startSteps, takeOver } from '../lib/audio'
import { isLive, onLive, startLive, stopLive } from '../lib/live'
import { bass, channel, drum, keys } from '../lib/synth'
import { STYLES } from '../lib/styles'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, Icon, Knob, PLAY, STOP, SaveAs, Sheet, Slider, Toggle, useFrame, useHeadphones, useStore } from './kit'

const hz = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`)
const W = 320, TOP = 8, X = (i: number) => 16 + (i * (W - 32)) / 9

/** Smooth line through the ten points. */
function curve(eq: number[], Y: (db: number) => number) {
  const q = eq.map((v, i) => [X(i), Y(v)])
  return q.slice(1).reduce((d, [x, y], i) => { const [px, py] = q[i], a = q[i - 1] ?? q[i], b = q[i + 2] ?? [x, y]; return `${d} C${px + (x - a[0]) / 6} ${py + (y - a[1]) / 6} ${x - (b[0] - px) / 6} ${y - (b[1] - py) / 6} ${x} ${y}` }, `M${q[0][0]} ${q[0][1]}`)
}

export function Equalizer({ eq, onChange }: { eq: number[]; onChange: (eq: number[]) => void }) {
  const box = useRef<SVGSVGElement>(null)
  // Drawn to the shape of its card, so circles stay round when the card is taller.
  const [H, setH] = useState(150)
  useLayoutEffect(() => {
    const look = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) setH((W * height) / width) })
    look.observe(box.current!.parentElement!)
    return () => look.disconnect()
  }, [])
  const Y = (db: number) => TOP + ((12 - db) / 24) * (H - TOP * 2)
  const [hold, setHold] = useState(-1)
  const put = (i: number, db: number) => onChange(eq.map((v, k) => (k === i ? Math.max(-12, Math.min(12, Math.round(db * 2) / 2)) : v)))
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const db = (y: number) => 12 - ((y - TOP) / (H - TOP * 2)) * 24
  return (
    <div className="eq">
      <div className="eqbox"><svg ref={box} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Graphic EQ"
        onPointerDown={e => { const p = at(e), i = Math.max(0, Math.min(9, Math.round((p.x - 16) / ((W - 32) / 9)))); e.currentTarget.setPointerCapture(e.pointerId); setHold(i); put(i, db(p.y)) }}
        onPointerMove={e => { if (hold >= 0) put(hold, db(at(e).y)) }} onPointerUp={() => setHold(-1)} onPointerCancel={() => setHold(-1)}>
        <defs><linearGradient id="eqline"><stop offset="0" stopColor="var(--clap)" /><stop offset=".5" stopColor="var(--ring)" /><stop offset="1" stopColor="var(--clap)" /></linearGradient>
          <linearGradient id="eqfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--clap)" stopOpacity=".25" /><stop offset="1" stopColor="var(--ring)" stopOpacity="0" /></linearGradient></defs>
        <path className="mid" d={`M8 ${Y(0)}H${W - 8}`} />
        {BANDS.map((_, i) => <g key={i}><path className="rail" d={`M${X(i)} ${TOP}V${H - TOP}`} /><path className="stem" d={`M${X(i)} ${Y(eq[i])}V${H - TOP}`} /></g>)}
        <path fill="url(#eqfill)" d={`${curve(eq, Y)} V${H - TOP} H${X(0)} Z`} /><path className="line" d={curve(eq, Y)} stroke="url(#eqline)" />
        {BANDS.map((f, i) => <circle key={f} cx={X(i)} cy={Y(eq[i])} r={hold === i ? 9 : 6} role="slider" tabIndex={0} aria-label={`${hz(f)} hertz`} aria-valuemin={-12} aria-valuemax={12} aria-valuenow={eq[i]}
          onKeyDown={e => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); put(i, eq[i] + d) } }} />)}
      </svg></div>
      <div className="freqs" aria-hidden="true">{BANDS.map((f, i) => <span key={f} className={hold === i ? 'on' : ''}>{hold === i ? `${eq[i] > 0 ? '+' : ''}${eq[i]}` : hz(f)}</span>)}</div>
    </div>
  )
}

export function Effects() {
  const { data, set, say } = useStore()
  const fx = data.fx
  // Any change switches the effects on, so what you touch is what you hear.
  const change = (c: Partial<Fx>) => set(d => ({ fx: { ...d.fx, on: true, preset: 'Custom', ...c } }))
  const [menu, setMenu] = useState(false)
  const [source, setSource] = useState<'' | 'riff' | 'mic'>('')
  const [error, setError] = useState('')
  const stopper = useRef<(() => void) | null>(null)
  // The input may already be on from the Band screen.
  const hearing = useSyncExternalStore(onLive, isLive)
  const bars = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  useWakeLock(!!source || hearing)
  const stop = useRef(() => { stopper.current?.(); stopper.current = null; if (alive.current) setSource('') }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); release(stop) } }, [stop])
  const riff = () => {
    if (source === 'riff') return stop()
    takeOver(stop); stop(); setError('')
    const st = STYLES.find(s => s.id === 'funk')!, out = channel()
    const r = startSteps(() => st.bpm, (_, s, t0) => {
      const t = t0 + (s * 15) / st.bpm
      if (st.groove.drums.kick[s]) drum('kick', t, out)
      if (st.groove.drums.snare[s]) drum('snare', t, out)
      const n = st.groove.bass[s]
      if (n !== null) bass(28 + n, t, 0.28, out)
      if (s === 6) keys([59, 62, 64, 67], t, 0.3, out)
    })
    stopper.current = () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) }
    setSource('riff')
  }
  const phones = useHeadphones()
  const live = async () => {
    if (hearing) { stopLive(); return stop() }
    takeOver(stop); stop(); setError('')
    try {
      await startLive(data.strip, data.monitor)
      if (!alive.current) return stopLive()
      stopper.current = stopLive
      setSource('mic')
    } catch (e) { setError(micProblem(e)) }
  }
  const peak = useRef([0, 0])
  useFrame(true, () => {
    const m = meters(), el = bars.current
    if (!el) return
    const scale = (d: number) => Math.max(0, Math.min(1, (d + 48) / 54))
    ;[m.left, m.right].forEach((d, i) => { peak.current[i] = Math.max(scale(d), peak.current[i] * 0.94 - 0.002); el.style.setProperty(i ? '--right' : '--left', String(Math.max(0, peak.current[i]))) })
    document.getElementById('cut')?.style.setProperty('--cut', String(Math.min(1, -m.cut / 24)))
  })
  const mine = data.fxPresets.find(x => `mine:${x.id}` === fx.preset)
  return (
    <section className="page split fxpage">
      <div className="col">
      <div className="card">
        <Toggle label="Effects" on={fx.on} onChange={on => set(d => ({ fx: { ...d.fx, on } }))} />
        <div className="presetrow">
          <label className="pick"><span>Presets</span><select value={fx.preset} onChange={e => { const v = e.target.value, own = data.fxPresets.find(x => `mine:${x.id}` === v); set({ fx: own ? { ...own.fx, on: true, preset: v } : { on: true, preset: v, ...FX_PRESETS[v] } }) }}>
            {!FX_PRESETS[fx.preset] && !mine && <option value={fx.preset}>Custom</option>}
            {Object.keys(FX_PRESETS).map(n => <option key={n}>{n}</option>)}
            {data.fxPresets.length > 0 && <optgroup label="Mine">{data.fxPresets.map(x => <option key={x.id} value={`mine:${x.id}`}>{x.name}</option>)}</optgroup>}
          </select></label>
          <button className="round" aria-label="Save preset" onClick={() => setMenu(true)}><Icon d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6" /></button>
        </div>
      </div>
      <div className="card"><strong>Graphic EQ</strong><Equalizer eq={fx.eq} onChange={eq => change({ eq })} /></div>
      </div>
      <div className="col">
      <div className="info">
        <div className="card unit"><Toggle label="Reverb" on={fx.reverb.on} onChange={on => change({ reverb: { ...fx.reverb, on } })} />
          <label className="mini">Space<select value={fx.reverb.space} onChange={e => change({ reverb: { ...fx.reverb, on: true, space: e.target.value as Space } })}><option>Room</option><option>Hall</option><option>Plate</option></select></label>
          <div className="dials"><div><small>Mix <b>{fx.reverb.mix}%</b></small><Knob label="Reverb mix" min={0} max={100} step={2} value={fx.reverb.mix} show={`${fx.reverb.mix}%`} onChange={mix => change({ reverb: { ...fx.reverb, on: true, mix } })} /></div>
            <div><small>Decay <b>{fx.reverb.decay.toFixed(1)}s</b></small><Knob label="Reverb decay" min={0.2} max={5} step={0.2} value={fx.reverb.decay} show={`${fx.reverb.decay} seconds`} onChange={decay => change({ reverb: { ...fx.reverb, on: true, decay } })} /></div></div></div>
        <div className="card unit"><Toggle label="Delay" on={fx.delay.on} onChange={on => change({ delay: { ...fx.delay, on } })} />
          <label className="mini">Time<select value={fx.delay.note} onChange={e => change({ delay: { ...fx.delay, on: true, note: e.target.value as NoteLength } })}>{Object.keys(NOTE_LENGTHS).map(n => <option key={n}>{n}</option>)}</select></label>
          <div className="dials"><div><small>Feedback <b>{fx.delay.feedback}%</b></small><Knob label="Delay feedback" min={0} max={85} step={5} value={fx.delay.feedback} show={`${fx.delay.feedback}%`} onChange={feedback => change({ delay: { ...fx.delay, on: true, feedback } })} /></div></div></div>
      </div>
      <div className="card"><Toggle label="Compressor" on={fx.comp.on} onChange={on => change({ comp: { ...fx.comp, on } })} />
        <div className="two"><Slider label="Threshold" unit=" dB" min={-48} max={0} value={fx.comp.threshold} onChange={threshold => change({ comp: { ...fx.comp, on: true, threshold } })} /><Slider label="Gain" unit=" dB" min={0} max={12} value={fx.comp.gain} onChange={gain => change({ comp: { ...fx.comp, on: true, gain } })} /></div>
        <small>Gain Reduction</small><div id="cut" className="cut" role="img" aria-label="Gain reduction meter"><i /></div><div className="scale" aria-hidden="true">{[0, -6, -12, -18, -24].map(n => <span key={n}>{n}</span>)}</div></div>
      <div className="card" ref={bars}><div className="between"><strong>Master Output</strong><small>dB</small></div>
        <div className="vu" role="img" aria-label="Output level, left and right"><span>L</span><i className="l" /><span>R</span><i className="r" /></div><div className="scale vuscale" aria-hidden="true">{[-48, -36, -24, -12, 0, '+6'].map(n => <span key={n}>{n}</span>)}</div>
        <Toggle label="Limiter" on={fx.limiter} onChange={limiter => change({ limiter })} /></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint">Effects shape everything the app plays: songs, recordings, grooves and backing tracks. Live input adds a short delay on phones. Use headphones with it, or it will squeal.</p>
      <div className="dock"><button className={source === 'riff' ? 'big live' : 'big'} onClick={riff}><Icon d={source === 'riff' ? STOP : PLAY} />{source === 'riff' ? 'Stop riff' : 'Test riff'}</button><button className={hearing ? 'big live' : 'big alt'} onClick={() => { if (hearing) void live(); else phones.ask(() => void live()) }}>{hearing ? 'Stop input' : 'Live input'}</button></div>
      {phones.sheet}
      {menu && <Sheet menu title="My presets" onClose={() => setMenu(false)}>
        <SaveAs label="Name this sound" onSave={name => { const id = newId(); set(d => ({ fxPresets: [...d.fxPresets, { id, name, fx: d.fx }], fx: { ...d.fx, preset: `mine:${id}` } })); say(`Saved ${name}`); setMenu(false) }} />
        {data.fxPresets.map(x => <div className="row" key={x.id}><button className="rowmain" onClick={() => { set({ fx: { ...x.fx, on: true, preset: `mine:${x.id}` } }); setMenu(false) }}><strong>{x.name}</strong></button><Delete what={x.name} onDelete={() => set(d => ({ fxPresets: d.fxPresets.filter(y => y.id !== x.id) }))} /></div>)}
      </Sheet>}
    </section>
  )
}
