import { needsLoop } from '../lib/background'
import { useRef, useState } from 'react'
import { MAX_BPM, METERS, MIN_BPM, SOUNDS, SUBDIVISIONS, TapTempo, clampBpm, type Click, type Level, type MetroConfig, type SoundId } from '../lib/rhythm'
import { audio, playClick } from '../lib/audio'
import { mix } from '../lib/synth'
import { newId } from '../lib/store'
import { useBand } from './Band'
import { Delete, Icon, PLAY, Pick, Ring, STOP, SaveAs, Seg, Sheet, Slider, Stepper, Toggle, useFrame, useStore } from './kit'

export interface MetroControl { playing: boolean; toggle: () => void; now: () => Click | null }

const SUB_NAMES = { none: 'Quarter notes', eighths: 'Eighth notes', triplets: 'Triplets', sixteenths: 'Sixteenth notes' }
const SOUND_ICONS: Record<SoundId, string> = {
  click: 'M9 3h6l4 18H5L9 3zM12 15l5-8', wood: 'M3 9h18v7H3zM3 12.500h12M7 16v3M17 16v3',
  cowbell: 'M9 4h6l4 15H5zM10 4V2h4v2', digital: 'M3 12h4V6h5v12h5v-6h4',
}
const TAP = 'M12 11V4.500a1.500 1.500 0 0 1 3 0V11l3.500 1a2 2 0 0 1 1.500 2.300L19 19a3 3 0 0 1-3 2.500h-3a4 4 0 0 1-3.200-1.600L6 15a1.600 1.600 0 0 1 2.500-2L12 15'

/** Small note drawing: 1 is a quarter, 2 eighths, 3 a triplet, 4 sixteenths. */
function Notes({ n }: { n: number }) {
  const w = 12, x = (i: number) => 5 + i * w
  return <svg viewBox={`0 0 ${10 + (n - 1) * w} 24`} aria-hidden="true">
    {Array.from({ length: n }, (_, i) => <g key={i}><ellipse cx={x(i)} cy="20" rx="3.6" ry="2.700" stroke="none" /><path d={`M${x(i) + 3} 20V${n === 3 ? 9 : 5}`} strokeWidth="1.500" /></g>)}
    {n > 1 && <path d={`M${x(0) + 2.300} ${n === 3 ? 10 : 6}H${x(n - 1) + 3.700}`} strokeWidth="3" />}
    {n === 4 && <path d={`M${x(0) + 2.300} 11H${x(n - 1) + 3.700}`} strokeWidth="2.500" />}
    {n === 3 && <text x={x(1) + 3} y="6.500" fontSize="8" fontWeight="700" textAnchor="middle" stroke="none">3</text>}
  </svg>
}

export function Metronome({ ctl }: { ctl: MetroControl }) {
  const { data, set, say } = useStore()
  const band = useBand()
  const m = data.metro
  const change = (c: Partial<MetroConfig>) => set(d => ({ metro: { ...d.metro, ...c } }))
  const [click, setClick] = useState<Click | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [gig, setGig] = useState<{ id: string; at: number } | null>(null)
  const tap = useRef(new TapTempo())
  useFrame(ctl.playing, () => { const c = ctl.now(); if (c && (c.time !== click?.time)) setClick(c) })
  const last = useRef<number | null>(null), turn = useRef(0)
  const angle = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) / (2 * Math.PI) }
  const live = ctl.playing ? click : null
  const eighths = /\/8$/.test(m.meter)
  const setBeats = (beats: Level[]) => change({ beats, meter: METERS.find(x => x.name === m.meter && x.beats.length === beats.length)?.name ?? 'custom' })
  const onTap = () => { const b = tap.current.tap(performance.now()); if (b) change({ bpm: b }) }
  const tapProps = { onPointerDown: onTap, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') onTap() } }
  const pickSound = (sound: SoundId) => {
    change({ sound })
    if (!ctl.playing) { const c = audio(); playClick(c, mix(), { time: c.currentTime + 0.03, level: 2, sub: 0, silent: false }, sound) }
  }
  const list = gig && data.setlists.find(s => s.id === gig.id)
  const songs = list ? list.songs.map(id => data.songs.find(s => s.id === id)).filter(s => s !== undefined) : []
  const goSong = (id: string, at: number) => {
    const l = data.setlists.find(s => s.id === id)!, song = data.songs.find(s => s.id === l.songs.filter(x => data.songs.some(y => y.id === x))[at])
    setGig({ id, at }); setChoosing(false); band.showSong(song ?? null)
    if (song?.bpm) change({ bpm: clampBpm(song.bpm) })
  }

  return (
    <section className="page metro split">
      <div className="col">
      {list && songs.length > 0 && <div className="card gig">
        <div><small>{list.name}, song {gig!.at + 1} of {songs.length}</small><strong>{songs[gig!.at]?.title}</strong><small>{songs[gig!.at]?.bpm ? `${songs[gig!.at].bpm} bpm` : 'No tempo saved for this song'}</small></div>
        <div className="btns"><button disabled={!gig!.at} onClick={() => goSong(gig!.id, gig!.at - 1)}>Prev</button><button disabled={gig!.at >= songs.length - 1} onClick={() => goSong(gig!.id, gig!.at + 1)}>Next</button><button className="quiet" onClick={() => { setGig(null); band.showSong(null) }}>End</button></div>
      </div>}
      <div className="tempo">
        <button aria-label="Slower" onClick={() => change({ bpm: clampBpm(m.bpm - 1) })}>−</button>
        <div className="dialer" role="slider" tabIndex={0} aria-label="Tempo" aria-valuemin={MIN_BPM} aria-valuemax={MAX_BPM} aria-valuenow={m.bpm}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); last.current = angle(e) }} onPointerMove={e => { if (last.current === null) return; const a = angle(e); let d = a - last.current; if (d > 0.5) d -= 1; if (d < -0.5) d += 1; last.current = a; turn.current += d * (MAX_BPM - MIN_BPM); const whole = Math.trunc(turn.current); if (whole) { turn.current -= whole; set(x => ({ metro: { ...x.metro, bpm: clampBpm(x.metro.bpm + whole) } })) } }}
          onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }} onKeyDown={e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); change({ bpm: clampBpm(m.bpm + d) }) } }}>
          <Ring dot size={168} value={(m.bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)}><output className="bpm">{m.bpm}</output><span>BPM{eighths && <><br />eighth notes</>}</span></Ring></div>
        <button aria-label="Faster" onClick={() => change({ bpm: clampBpm(m.bpm + 1) })}>+</button>
      </div>
      <p className="caption new">Beat counter</p>
      <div className={'beats' + (live?.silent ? ' hush' : '')} style={{ gridTemplateColumns: `repeat(${m.beats.length > 6 ? Math.ceil(m.beats.length / 2) : m.beats.length}, 1fr)` }}>
        {m.beats.map((b, i) => (
          <button key={i} className={`lv${b}` + (live?.beat === i ? ' hit' : '')} aria-label={`Beat ${i + 1}: ${['off', 'normal', 'accent'][b]}`}
            onClick={() => setBeats(m.beats.map((x, k) => (k === i ? (((x + 2) % 3) as Level) : x)))}><i key={live?.beat === i ? `${live.bar}` : ''} /><span>{i + 1}</span></button>
        ))}
      </div>
      <p className="hint">{live?.silent ? 'Silent bar: keep counting' : 'Turn the ring to set the tempo. Tap a beat for accent, normal or off.'}</p>
      <div className="two new">
        <button {...tapProps}>Tap Tempo</button>
        <Pick label="Time" value={m.meter} onChange={v => { const x = METERS.find(x => x.name === v); if (x) change({ meter: x.name, beats: x.beats }) }}>
          {m.meter === 'custom' && <option value="custom">{m.beats.length} beats</option>}
          {METERS.map(x => <option key={x.name}>{x.name}</option>)}
        </Pick>
      </div>
      <Stepper label="Beats in a bar" value={m.beats.length} min={1} max={16} onChange={n => setBeats(n > m.beats.length ? [...m.beats, 1] : m.beats.slice(0, n))} />
      </div>
      <div className="col">
      <div className="block"><h2>Tempo division</h2>
      <Seg label="Tempo division" value={m.sub} options={SUBDIVISIONS.map(s => ({ ...s, name: SUB_NAMES[s.id], icon: <Notes n={s.offsets.length} /> }))} onChange={sub => change({ sub })} />
      <div className="two new">
        <Slider label="Volume" unit="%" value={Math.round(m.volume * 100)} onChange={v => change({ volume: v / 100 })} />
        <Slider label="Swing" unit="%" disabled={m.sub !== 'eighths' && m.sub !== 'sixteenths'} value={Math.round(m.swing * 100)} step={5} onChange={v => change({ swing: v / 100 })} />
      </div>
      {m.sub !== 'eighths' && m.sub !== 'sixteenths' && <p className="hint">Swing works with eighth and sixteenth notes.</p>}</div>
      <div className="block"><h2>Accent sounds</h2>
      <div className="sounds" role="radiogroup" aria-label="Accent sounds">{SOUNDS.map(s => <button key={s.id} role="radio" aria-checked={m.sound === s.id} onClick={() => pickSound(s.id)}><Icon d={SOUND_ICONS[s.id]} />{s.name}</button>)}</div>
      {needsLoop() && <>
        <Toggle label="Keep playing in other apps" on={data.background} onChange={on => { set({ background: on }); if (ctl.playing) ctl.toggle() }} />
        {data.background && <p className="hint">Changing a setting starts the bar again.</p>}
      </>}</div>
      <div className="block"><h2>Training</h2>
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
      </div>}</div>
      <div className="block"><h2>Saved settings</h2>
      {data.presets.map(p => <div className="row" key={p.id}><button className="rowmain" onClick={() => { set({ metro: p.config }); say(`Loaded ${p.name}`) }}><strong>{p.name}</strong><span>{p.config.bpm} bpm, {p.config.meter === 'custom' ? `${p.config.beats.length} beats` : p.config.meter}</span></button><Delete what={p.name} onDelete={() => set(d => ({ presets: d.presets.filter(x => x.id !== p.id) }))} /></div>)}
      <SaveAs label="Name these settings" onSave={name => set(d => ({ presets: [...d.presets, { id: newId(), name, config: d.metro }] }))} /></div>
      </div>
      <div className="dock round-dock">
        <button className="card setmode" onClick={() => setChoosing(true)}><strong>Setlist Mode</strong><small>{list ? `${list.name} (${gig!.at + 1}/${songs.length})` : 'Choose a set'}</small></button>
        <button className={ctl.playing ? 'play live' : 'play'} aria-label={ctl.playing ? 'Stop' : 'Start'} onClick={ctl.toggle}><Icon d={ctl.playing ? STOP : PLAY} /></button>
        <button className="round" aria-label="Quick tap" {...tapProps}><Icon d={TAP} /></button>
      </div>
      {choosing && <Sheet menu title="Setlist Mode" onClose={() => setChoosing(false)}>
        <p>Pick a setlist and the click follows the tempo of each song.</p>
        {data.setlists.filter(s => s.songs.some(x => data.songs.some(y => y.id === x))).map(s => <button key={s.id} className="rowmain" onClick={() => goSong(s.id, 0)}><strong>{s.name}</strong><span>{s.songs.length} {s.songs.length === 1 ? 'song' : 'songs'}</span></button>)}
        {!data.setlists.some(s => s.songs.length) && <p className="hint">No setlists yet. Make one in Songs, Songbook, Setlists.</p>}
      </Sheet>}
    </section>
  )
}
