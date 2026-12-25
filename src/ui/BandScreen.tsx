/** The Band tool: connecting, recording and a mixer with one channel strip for each member. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { FX_PRESETS, meters, type Fx } from '../lib/fx'
import { micProblem } from '../lib/audio'
import { isLive, livePeak, onLive, startLive, stopLive, meterProblem } from '../lib/live'
import { canPickOutput } from '../lib/input'
import type { Channel, Devices } from '../lib/band'
import type { BandCount } from '../lib/countin'
import { autoGain, type Strip as StripSettings } from '../lib/strip'
import { newId, type Mix } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { useBand, type Change, useInputMeter } from './Band'
import { Equalizer } from './Effects'
import { Knob, Pick, Slider, Toggle, useFrame, useHeadphones, useStore, Delete, Sheet } from './kit'

interface Member extends Channel, Devices { id: string; name: string; fx: Fx; level: number; locked: string; you: boolean }

const signed = (v: number) => `${v > 0 ? '+' : ''}${v}`
const side = (v: number) => (v ? `${v < 0 ? 'L' : 'R'}${Math.abs(v)}` : 'C')

export function BandScreen() {
  const band = useBand()
  const { data, set, say } = useStore()
  const hearing = useSyncExternalStore(onLive, isLive)
  useWakeLock(hearing)
  useInputMeter(true)
  const deaf = useSyncExternalStore(onLive, meterProblem)
  const [picked, setPicked] = useState('me')

  const me: Member = { id: 'me', name: data.player.trim() || 'You', you: true, fx: data.fx, level: data.monitor, strip: data.strip, input: data.input, output: data.output, locked: '', ...band.devices }
  const others: Member[] = band.role === 'lead' ? Object.entries(band.players).map(([id, p], i) => ({
    ...p, id, you: false, name: p.name || `Player ${i + 2}`,
    locked: p.sound ? '' : 'Hasn’t allowed changes. They can switch it on in their Band screen.',
  })) : []
  const all = [me, ...others]
  const one = all.find(m => m.id === picked) ?? me

  const change = (m: Member, c: Change) => {
    if (!m.you) return band.change(m.id, c)
    const { level, ...rest } = c
    set({ ...rest, ...(level === undefined ? {} : { monitor: level }) })
  }
  /** Solo silences every other strip that can be changed, until it is switched off. */
  const solo = (m: Member) => {
    const next = all.map(x => ({ x, on: x.id === m.id ? !x.strip.solo : x.strip.solo }))
    const any = next.some(n => n.on && !n.x.locked)
    for (const { x, on } of next) if (!x.locked && (on !== x.strip.solo || (any && !on) !== x.strip.held)) change(x, { strip: { ...x.strip, solo: on, held: any && !on } })
  }
  // If the soloed member leaves, the others come back. A member's own screen leaves this to the leader.
  const stuck = band.role !== 'follow' && !all.some(m => m.strip.solo && !m.locked) && all.some(m => m.strip.held && !m.locked)
  useEffect(() => { if (stuck) for (const m of all) if (m.strip.held && !m.locked) change(m, { strip: { ...m.strip, held: false } }) }, [stuck])
  const sound = (m: Member, c: Partial<Fx>) => change(m, { fx: { ...m.fx, on: true, preset: 'Custom', ...c } })
  const phones = useHeadphones()
  const start = async () => { try { await startLive(data.strip, data.monitor) } catch (e) { say(micProblem(e)) } }
  const hear = () => { if (hearing) stopLive(); else phones.ask(() => void start()) }

  return (
    <section className="page split band">
      <div className="col">
      <div className="btns">
        <button className={hearing ? 'live' : 'alt'} onClick={hear}>{hearing ? 'Stop my instrument' : 'Hear my instrument'}</button>
        <button onClick={() => void band.findDevices()}>Find inputs</button>
      </div>
      {phones.sheet}
      {hearing && <p className="hint">Use wired headphones, or it will squeal.</p>}
      {deaf && !hearing && <p className="hint" role="status">{deaf}</p>}
      <div className="mixer" role="group" aria-label="Mixer">
        {all.map(m => <Channel key={m.id} m={m} picked={one.id === m.id} onPick={() => setPicked(m.id)} change={c => change(m, c)} sound={c => sound(m, c)} solo={all.length > 1 ? () => solo(m) : undefined} />)}
        <Main />
      </div>
      <AutoLevel members={all} change={change} />
      <Mixes members={all} change={change} />
      </div>

      <div className="col">
      {!band.role && <Connect first />}
      {band.role === 'lead' && <Recording />}
      <div className="block">
        <h2>{one.you ? 'Your sound' : `${one.name}’s sound`}</h2>
        {one.locked ? <p className="hint">{one.locked}</p> : <>
          <Pick label="Preset" value={FX_PRESETS[one.fx.preset] ? one.fx.preset : 'Custom'} onChange={v => { if (FX_PRESETS[v]) change(one, { fx: { on: true, preset: v, ...FX_PRESETS[v] } }) }}>
            {!FX_PRESETS[one.fx.preset] && <option value="Custom">Custom</option>}
            {Object.keys(FX_PRESETS).map(n => <option key={n}>{n}</option>)}
          </Pick>
          <Toggle label="Effects" on={one.fx.on} onChange={on => change(one, { fx: { ...one.fx, on } })} />
          <Equalizer eq={one.fx.eq} onChange={eq => sound(one, { eq })} />
          <Toggle label="Compressor" on={one.fx.comp.on} onChange={on => sound(one, { comp: { ...one.fx.comp, on } })} />
          <Slider label="Reverb length" unit="s" min={0.2} max={5} step={0.2} value={one.fx.reverb.decay} onChange={decay => sound(one, { reverb: { ...one.fx.reverb, decay: Number(decay.toFixed(1)) } })} />
        </>}
        {!one.you && <>
          <button disabled={band.testing || band.recording || band.waiting !== null} onClick={() => band.testDelay(one.id)}>Test delay</button>
          {band.tests[one.id] && <p className="hint" role="status">{band.tests[one.id]}</p>}
        </>}
      </div>
      {band.role && <Connect />}
      <details className="help">
        <summary>What the mixer does</summary>
        <p className="hint">Each strip changes what that member hears on their own device. Sound isn’t sent between devices, and recordings are saved without these settings.</p>
        <p className="hint">Your peak meter moves while this screen is open, so you can set the level before recording. A member’s meter moves once they let the leader record them.{canPickOutput() ? '' : ' This browser picks the output in the device’s own settings.'}</p>
      </details>
      </div>
    </section>
  )
}

function Channel({ m, picked, onPick, change, sound, solo }: { m: Member; picked: boolean; onPick: () => void; change: (c: Change) => void; sound: (c: Partial<Fx>) => void; solo?: () => void }) {
  const band = useBand()
  const strip = (c: Partial<StripSettings>) => change({ strip: { ...m.strip, ...c } })
  const dial = (tone: string, label: string, value: number, min: number, max: number, step: number, text: string, to: (v: number) => void) =>
    <div className={`dial ${tone}`}><small>{label} <b>{text}</b></small><Knob label={`${m.name}, ${label}`} min={min} max={max} step={step} value={value} show={text} onChange={to} /></div>
  const device = (label: string, value: string, list: { id: string; name: string }[], to: (id: string) => void) =>
    <label className="mini">{label}<select aria-label={`${m.name}, ${label}`} disabled={!!m.locked} value={list.some(d => d.id === value) ? value : ''} onChange={e => to(e.target.value)}>
      <option value="">Default</option>{list.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>
  return (
    <div className={m.locked ? 'strip locked' : 'strip'}>
      <button className="name" aria-pressed={picked} onClick={onPick}>{m.name}</button>
      {device('Input', m.input, m.inputs, input => change({ input }))}
      {m.outputs ? device('Output', m.output, m.outputs, output => change({ output })) : <p className="mini">Output<span>Set on device</span></p>}
      <fieldset disabled={!!m.locked}>
        <button className={solo ? undefined : 'wide'} aria-pressed={m.strip.mute || m.strip.held} onClick={() => strip(m.strip.mute || m.strip.held ? { mute: false, held: false } : { mute: true })}>Mute</button>
        {solo && <button aria-pressed={m.strip.solo} onClick={solo}>Solo</button>}
        <button aria-pressed={m.strip.pad} onClick={() => strip({ pad: !m.strip.pad })}>Pad</button>
        <button aria-pressed={m.strip.lowcut} onClick={() => strip({ lowcut: !m.strip.lowcut })}>Low cut</button>
        {dial('red', 'Gain', m.strip.gain, -12, 24, 1, signed(m.strip.gain), gain => strip({ gain }))}
        {dial('green', 'High', m.strip.high, -15, 15, 1, signed(m.strip.high), high => strip({ high }))}
        {dial('green', 'Mid', m.strip.mid, -15, 15, 1, signed(m.strip.mid), mid => strip({ mid }))}
        {dial('green', 'Low', m.strip.low, -15, 15, 1, signed(m.strip.low), low => strip({ low }))}
        {dial('yellow', 'FX', m.fx.reverb.on ? m.fx.reverb.mix : 0, 0, 100, 2, `${m.fx.reverb.on ? m.fx.reverb.mix : 0}%`, mix => sound({ reverb: { ...m.fx.reverb, on: mix > 0, mix } }))}
        {dial('blue', 'Pan', m.strip.pan, -100, 100, 10, side(m.strip.pan), pan => strip({ pan }))}
        <div className="chfader">
        <Meter name={m.name} read={() => (m.you ? livePeak() : band.peaks[m.id] ?? -100)} />
        <input type="range" className="fader" aria-label={`${m.name}, volume`} min={0} max={200} step={5} value={m.level} onChange={e => change({ level: Number(e.target.value) })} />
        </div>
        <small><b>{m.level}%</b></small>
      </fieldset>
    </div>
  )
}

/** A member's input level: lights from -48 dB up, a line that holds the highest point, and a clip warning. */
function Meter({ name, read }: { name: string; read: () => number }) {
  const box = useRef<HTMLDivElement>(null), label = useRef<HTMLElement>(null)
  const state = useRef({ level: -100, hold: -100, held: 0, clipped: 0, text: '' })
  useFrame(true, () => {
    const s = state.current, now = performance.now(), db = read()
    s.level = Math.max(db, s.level - 1.5) // falls slowly enough to see
    if (db >= s.hold || now - s.held > 1500) { s.hold = db; s.held = now }
    if (db > -0.5) s.clipped = now
    const at = (v: number) => String(Math.max(0, Math.min(1, (v + 48) / 48)))
    box.current?.style.setProperty('--level', at(s.level))
    box.current?.style.setProperty('--hold', at(s.hold))
    box.current?.classList.toggle('clip', !!s.clipped && now - s.clipped < 2000)
    const text = s.hold <= -60 ? '– dB' : s.clipped && now - s.clipped < 2000 ? 'CLIP' : `${Math.round(s.hold)} dB`
    if (text !== s.text && label.current) label.current.textContent = s.text = text
  })
  return (
    <div className="meter" ref={box} role="img" aria-label={`${name}, peak meter`}>
      <span><i /><b /></span>
      <small ref={label} />
    </div>
  )
}

/** Listens for a few seconds, then suggests a gain for each strip. Nothing changes until Apply. */
function AutoLevel({ members, change }: { members: Member[]; change: (m: Member, c: Change) => void }) {
  const band = useBand()
  const [left, setLeft] = useState(0)
  const [found, setFound] = useState<{ id: string; name: string; to: number | 'hot' | 'quiet' | 'locked'; from: number }[] | null>(null)
  const now = useRef({ members, peaks: band.peaks, players: band.players }); now.current = { members, peaks: band.peaks, players: band.players }
  const top = useRef<Record<string, number>>({})
  useEffect(() => {
    if (!left) return
    const read = setInterval(() => { for (const m of now.current.members) top.current[m.id] = Math.max(top.current[m.id] ?? -100, m.you ? livePeak() : now.current.peaks[m.id] ?? -100) }, 50)
    const next = setTimeout(() => {
      if (left === 1) setFound(now.current.members.map(m => ({ id: m.id, name: m.name, from: m.strip.gain,
        to: m.locked ? 'locked' as const : autoGain(top.current[m.id] ?? -100, m.strip, m.you ? isLive() : !!now.current.players[m.id]?.live) })))
      setLeft(left - 1)
    }, 1000)
    return () => { clearInterval(read); clearTimeout(next) }
  }, [left])
  const apply = () => {
    for (const f of found!) { const m = now.current.members.find(m => m.id === f.id); if (m && typeof f.to === 'number') change(m, { strip: { ...m.strip, gain: f.to } }) }
    setFound(null)
  }
  const why = { hot: 'Too loud going in. Turn it down on the phone, interface or instrument.', quiet: 'No sound heard. Check the input, and that they let the leader record them.', locked: 'Hasn’t allowed changes.' }
  return <>
    <button disabled={left > 0 || band.recording} onClick={() => { top.current = {}; setLeft(8) }}>{left ? `Play now, ${left}` : 'Auto level'}</button>
    {found && <Sheet title="Suggested gain" onClose={() => setFound(null)}>
      {found.map(f => <p key={f.id}><b>{f.name}</b>: {typeof f.to === 'number' ? (f.to === f.from ? `keep ${signed(f.to)}` : `${signed(f.from)} to ${signed(f.to)}`) : why[f.to]}</p>)}
      <p className="hint">Gain changes what each player hears. Recordings are saved without it.</p>
      <div className="btns"><button disabled={!found.some(f => typeof f.to === 'number' && f.to !== f.from)} onClick={apply}>Apply</button><button className="quiet" onClick={() => setFound(null)}>Close</button></div>
    </Sheet>}
  </>
}

/** Whole mixer setups, saved under a name and brought back with one tap. */
function Mixes({ members, change }: { members: Member[]; change: (m: Member, c: Change) => void }) {
  const { data, set, say } = useStore()
  const [name, setName] = useState('')
  const save = () => {
    const title = name.trim()
    if (!title) return
    const channels = members.filter(m => !m.locked).map(m => ({ who: m.you ? '' : m.name, strip: { ...m.strip, solo: false, held: false }, fx: m.fx, level: m.level }))
    const old = data.mixes.find(x => x.name.toLowerCase() === title.toLowerCase())
    if (!old && data.mixes.length >= 20) return say('You have 20 saved mixes. Delete one first.')
    const mix = { id: old?.id ?? newId(), name: title, main: data.master, channels }
    set({ mixes: old ? data.mixes.map(x => (x.id === old.id ? mix : x)) : [...data.mixes, mix] }); setName(''); say('Mix saved')
  }
  const use = (mix: Mix) => {
    const missed: string[] = []
    for (const c of mix.channels) {
      const m = members.find(m => (c.who ? !m.you && m.name.toLowerCase() === c.who.toLowerCase() : m.you))
      if (!m || m.locked) { if (c.who) missed.push(c.who); continue }
      change(m, { strip: c.strip, fx: c.fx, level: c.level })
    }
    set({ master: mix.main }); say(missed.length ? `Applied. Not changed: ${missed.join(', ')}` : 'Mix applied')
  }
  return (
    <div className="block">
      <h2>Saved mixes</h2>
      <form className="searchbar" onSubmit={e => { e.preventDefault(); save() }}>
        <input aria-label="Name for this mix" placeholder="Name this mix" maxLength={40} value={name} onChange={e => setName(e.target.value)} />
        <button className="alt" disabled={!name.trim()}>Save</button>
      </form>
      {data.mixes.map(x => <div className="between" key={x.id}><button onClick={() => use(x)}>{x.name}</button><Delete what={x.name} onDelete={() => set({ mixes: data.mixes.filter(y => y.id !== x.id) })} /></div>)}
    </div>
  )
}

/** The main fader and output meters for this device. */
function Main() {
  const { data, set } = useStore()
  const box = useRef<HTMLDivElement>(null)
  useFrame(true, () => {
    const v = meters()
    ;[v.left, v.right].forEach((db, i) => box.current?.style.setProperty(i ? '--right' : '--left', String(Math.max(0, Math.min(1, (db + 48) / 54)))))
  })
  return (
    <div className="strip main" ref={box}>
      <p className="name">Main</p>
      <small>This device</small>
      <div className="chfader">
        <div className="meter">
          <div className="stereo" role="img" aria-label="Output level, left and right"><span><i className="l" /></span><span><i className="r" /></span></div>
          <small>L R</small>
        </div>
        <input type="range" className="fader" aria-label="Main volume" min={0} max={100} step={5} value={data.master} onChange={e => set({ master: Number(e.target.value) })} />
      </div>
      <small><b>{data.master}%</b></small>
    </div>
  )
}

function Recording() {
  const band = useBand()
  const { data, set } = useStore()
  const list = Object.values(band.players)
  const out = list.filter(p => !p.record).map(p => p.name || 'A member')
  return (
    <div className="block">
      {band.recording ? <p role="status">{band.counted ? `Get ready: ${band.counted}` : 'Recording everyone now.'}</p>
        : band.waiting === null && <Pick label="Before recording" value={data.bandCount} onChange={v => set({ bandCount: v as BandCount })}>
          <option value="off">No count-in</option><option value="in">Count-in</option><option value="all">Count-in and click</option>
        </Pick>}
      {band.waiting !== null
        ? <><p role="status">Getting the tracks from {band.waiting || 'the others'}…</p><button onClick={band.saveNow}>Save what has arrived</button></>
        : <button className={band.recording ? 'big live' : 'big'} onClick={band.record}>{band.counted ? 'Cancel' : band.recording ? 'Stop recording' : 'Record everyone'}</button>}
      {data.bandCount !== 'off' && <p className="hint">Every device counts one bar at {data.metro.bpm} bpm, the tempo in Metronome.{data.bandCount === 'all' ? ' Use headphones, so the click stays out of the recording.' : ''}</p>}
      {out.length > 0 && <p className="error" role="alert">Not being recorded: {out.join(', ')}. Ask them to switch on “Let the leader record me” before you start.</p>}
      <p className="hint">{list.filter(p => p.record).length} of {list.length} others allow recording. Everyone’s tracks are saved here in Band, Recordings, and each member also keeps their own.</p>
      <Toggle label="Keep everyone on my sound" on={band.sync} onChange={band.setSync} />
    </div>
  )
}

/** `first` puts it at the top on a phone, before the mixer. */
function Connect({ first }: { first?: boolean }) {
  const band = useBand()
  const [typed, setTyped] = useState('')
  const { data, set } = useStore()
  return (
    <div className={first ? 'block first' : 'block'}>
      <label className="field"><span>Your name in the band</span><input value={data.player} maxLength={30} placeholder="Ana" onChange={e => set({ player: e.target.value })} /></label>
      {!band.role ? <>
        <p>Connect other devices to share the click, the song on screen, sound settings and recording.</p>
        <button className="big" disabled={band.busy} onClick={band.start}>Start a band</button>
        <form className="searchbar" onSubmit={e => { e.preventDefault(); if (typed.length === 6) band.join(typed) }}>
          <input inputMode="numeric" aria-label="6-digit code" placeholder="6-digit code" value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          <button className="alt" disabled={band.busy || typed.length !== 6}>Join</button>
        </form>
        {band.busy && <p className="hint" role="status">Connecting…</p>}
      </> : <>
        {band.role === 'lead' ? <>
          <p className="bandcode">{band.code}</p>
          <p>Type this code on the other devices. {band.count === 1 ? '1 device has joined.' : `${band.count} devices have joined.`}</p>
        </> : <>
          <p>Following band {band.code}. The leader controls the click.</p>
          <Toggle label="Let the leader set my sound" on={band.allowSound} onChange={on => { band.setAllowSound(on); if (on) void band.findDevices() }} />
          <Toggle label="Let the leader record me" on={band.allowRecord} onChange={band.setAllowRecord} />
          {band.allowRecord && <p className="hint">Your own track is also saved on this device, in Band, Recordings.</p>}
          {band.allowSound && <p className="hint">The leader can change your channel, input and output. Switch this off to get your own settings back.</p>}
          {band.recording && <p className="error" role="status">{band.counted ? `Get ready: ${band.counted}` : 'Recording your instrument now.'}</p>}
        </>}
        <div className="btns"><button disabled={band.role === 'lead' && !band.count} onClick={band.sendStuff}>Send my stuff</button><button className="quiet" onClick={band.leave}>{band.role === 'lead' ? 'End the band' : 'Leave'}</button></div>
      </>}
      {band.error && <p className="error" role="alert">{band.error}</p>}
    </div>
  )
}
