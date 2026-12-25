import { useEffect, useRef, useState } from 'react'
import { audio, audioMode, capture, makeTicker, micProblem, openMic, playClick, release, takeOver, type Capture, type Mic } from '../lib/audio'
import { impulse, output } from '../lib/fx'
import { KINDS, isBandTake, loudness, overdub, picture, redoPlan, stamp, type Kind, type Project, type Track } from '../lib/multi'
import { projects, readyProjects, saveFile, takes, type Take } from '../lib/files'
import { loud, wav } from '../lib/shift'
import { EARLY, barOf } from '../lib/countin'
import { evened, level as levelAll, loudMix, matched, presence, squeeze, type Clip } from '../lib/edit'
import { Editor, type Range } from './Editor'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, Icon, PLAY, Seg, Sheet, clock, useFrame, useStore } from './kit'

const make = (kind: Kind, n = 0): Track => ({ id: newId(), kind, name: KINDS.find(k => k.id === kind)!.name + (n ? ` ${n + 1}` : ''), mute: false, solo: false, volume: 0.8, start: 0, blob: null })
const fresh = (): Project => ({ id: newId(), name: 'Scratchpad', date: Date.now(), master: 0.8, tracks: [make('bass')] })
const LIMIT = 600
/** One reverb and one echo, shared by every track. Each track sends as much of itself as it is set to. */
function room(c: BaseAudioContext, out: AudioNode) {
  const verb = c.createConvolver(), echo = c.createDelay(1), again = c.createGain()
  verb.buffer = impulse(c, 'Hall', 1.8); echo.delayTime.value = 0.3; again.gain.value = 0.35
  verb.connect(out); echo.connect(again).connect(echo); echo.connect(out)
  return { verb, echo }
}
/** A track's tone, compressor and pan, on the way to `out`. Returns where its sound goes in, and how to change it while playing. */
function shape(c: BaseAudioContext, t: Track, out: AudioNode, fx: ReturnType<typeof room>) {
  const cut = c.createBiquadFilter(), bass = c.createBiquadFilter(), mid = c.createBiquadFilter(), treble = c.createBiquadFilter()
  const comp = c.createDynamicsCompressor(), pan = c.createStereoPanner(), verb = c.createGain(), echo = c.createGain()
  cut.type = 'highpass'; bass.type = 'lowshelf'; bass.frequency.value = 150; mid.type = 'peaking'; mid.frequency.value = 800; mid.Q.value = 0.8; treble.type = 'highshelf'; treble.frequency.value = 3000
  comp.attack.value = 0.008; comp.release.value = 0.2; comp.knee.value = 6
  const set = (t: Track) => {
    const s = squeeze(t.comp ?? 0)
    cut.frequency.value = t.lowcut ? 90 : 10; bass.gain.value = t.bass ?? 0; mid.gain.value = t.mid ?? 0; treble.gain.value = t.treble ?? 0
    comp.threshold.value = s.threshold; comp.ratio.value = s.ratio; pan.pan.value = (t.pan ?? 0) / 100
    verb.gain.value = (t.reverb ?? 0) / 100; echo.gain.value = (t.echo ?? 0) / 150
  }
  set(t)
  cut.connect(bass).connect(mid).connect(treble).connect(comp).connect(pan).connect(out)
  pan.connect(verb).connect(fx.verb); pan.connect(echo).connect(fx.echo)
  return { into: cut as AudioNode, set }
}
/** Seconds that reverb and echo ring on after the last note. */
const ring = (tracks: Track[]) => (tracks.some(t => t.reverb || t.echo) ? 2.5 : 0)
interface Run { until?: number; tones: Map<string, ReturnType<typeof shape>>; t0: number; from: number; sources: AudioBufferSourceNode[]; gains: Map<string, GainNode>; master: GainNode; stopClick: () => void; mic?: Mic; cap?: Capture; armed?: string; /** The part being redone. */ punch?: Range; count: number }

/** The recorder. With `band`, it plays back and mixes the band's takes, and records only to redo a part. */
export function Studio({ band = false }: { band?: boolean }) {
  const { data, set, say, go } = useStore()
  const [p, setP] = useState<Project | null>(null)
  const [none, setNone] = useState(false)
  const mine = (x: Project) => isBandTake(x) === band
  const [arm, setArm] = useState('')
  const [state, setState] = useState<'idle' | 'play' | 'record' | 'busy'>('idle')
  const [pos, setPos] = useState(0)
  const [click, setClick] = useState(!band)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [menu, setMenu] = useState(false)
  const [all, setAll] = useState<Project[]>([])
  const [list, setList] = useState<Take[]>([])
  const [url, setUrl] = useState<{ id: string; src: string } | null>(null)
  const sound = useRef(new Map<string, AudioBuffer>())
  const [editing, setEditing] = useState(false)
  const [range, setRange] = useState<Range>({ from: 0, to: 1e9 })
  const history = useRef<{ tracks: Track[]; sound: Map<string, AudioBuffer> }[]>([])
  const [loaded, setLoaded] = useState(0)
  const run = useRef<Run | null>(null)
  const live = useRef({ p, click, metro: data.metro })
  live.current = { p, click, metro: data.metro }
  const alive = useRef(true)
  const small = useRef(new Float32Array(1024))
  useWakeLock(state === 'play' || state === 'record')

  // Saved a moment after each change, and when leaving.
  const keep = useRef<Project | null>(null)
  const quick = useRef<Awaited<ReturnType<typeof readyProjects>> | null>(null)
  const store = useRef((x: Project) => { const now = { ...x, date: Date.now() }; return quick.current ? quick.current.put(now).catch(() => projects.put(now)) : projects.put(now) }).current
  const flush = useRef(() => { const x = keep.current; keep.current = null; if (x) store(x).catch(() => { keep.current ??= x; const why = 'No space left on this device to save the project.'; if (alive.current) setError(why); else say(why) }) }).current
  const edit = (f: (x: Project) => Project) => setP(o => { if (!o) return o; const n = f(o); if (band) n.band = true; keep.current = n; return n })
  const track = (id: string, c: Partial<Track>) => edit(x => ({ ...x, tracks: x.tracks.map(t => (t.id === id ? { ...t, ...c } : t)) }))
  useEffect(() => { const t = setTimeout(flush, 500); return () => clearTimeout(t) }, [p, flush])

  const open = async (x: Project) => {
    halt(); flush(); setP(x); setPos(0); setArm(x.tracks.find(t => !t.blob)?.id ?? x.tracks[0]?.id ?? '')
    sound.current = new Map(); setLoaded(0); history.current = []; setRange({ from: 0, to: 1e9 })
    for (const t of x.tracks) if (t.blob) { try { const b = await audio().decodeAudioData(await t.blob.arrayBuffer()); if (!alive.current) return; sound.current.set(t.id, b); setLoaded(n => n + 1) } catch { setError(`${t.name} could not be read.`) } }
  }
  const refresh = () => takes.all().then(l => alive.current && setList(l.filter(t => !!t.band === band))).catch(() => {})
  useEffect(() => {
    alive.current = true
    readyProjects().then(q => { if (alive.current) quick.current = q; else q.close() }, () => {})
    projects.all().then(x => { const l = x.filter(mine); if (!alive.current) return; setAll(l); if (l[0]) void open(l[0]); else if (band) setNone(true); else void open(fresh()) }).catch(() => { if (alive.current) { setError('Projects can’t be saved in this browser mode.'); if (band) setNone(true); else void open(fresh()) } })
    void refresh()
    const hide = () => { leave(); flush() }
    addEventListener('pagehide', hide)
    return () => { removeEventListener('pagehide', hide); leave(); release(leave); alive.current = false; flush(); quick.current?.close(); quick.current = null }
  }, [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url.src) }, [url])

  const total = Math.max(8, ...(p?.tracks ?? []).map(t => (sound.current.has(t.id) ? t.start + sound.current.get(t.id)!.duration : 0)), state === 'record' ? pos + 2 : 0)
  const length = Math.max(0, ...(p?.tracks ?? []).map(t => (sound.current.has(t.id) ? t.start + sound.current.get(t.id)!.duration : 0)))

  const begin = (from: number, count: number, extra: Partial<Run>) => {
    const c = audio(), t0 = c.currentTime + 0.15 + count, x = live.current.p!
    const master = c.createGain(); master.gain.value = x.master; master.connect(output())
    const sources: AudioBufferSourceNode[] = [], gains = new Map<string, GainNode>(), tones = new Map<string, ReturnType<typeof shape>>()
    const fx = room(c, master)
    for (const t of x.tracks) {
      const b = sound.current.get(t.id)
      const g = c.createGain(); g.gain.value = loudness(t, x.tracks); const tone = shape(c, t, master, fx); g.connect(tone.into); gains.set(t.id, g); tones.set(t.id, tone)
      // The track being recorded stays quiet, so you never hear the old take under the new one. Before a part to redo, it plays.
      const mute = t.id === extra.armed
      if (!b || (mute && !extra.punch) || t.start + b.duration <= from) continue
      const s = c.createBufferSource(), cut = c.createGain(); s.buffer = b; s.connect(cut).connect(g)
      if (mute) { const at = t0 + extra.punch!.from - from; cut.gain.setValueAtTime(1, Math.max(0, at - 0.01)); cut.gain.linearRampToValueAtTime(0, at) }
      s.start(t0 + Math.max(0, t.start - from), Math.max(0, from - t.start)); sources.push(s)
    }
    // The click follows the project from its very start, so every take shares one beat.
    let next = -1
    const late = band ? EARLY : 0 // where a band take has its first beat
    const tick = () => {
      const { metro: m, click } = live.current, beat = 60 / m.bpm
      if (next < 0) next = Math.ceil((from - count) / beat - 1e-6)
      while (t0 + next * beat + late - from < c.currentTime + 0.15) {
        const at = t0 + next * beat + late - from, inCount = next * beat < from - 1e-6
        if ((click || inCount) && at > c.currentTime) playClick(c, c.destination, { time: at, level: m.beats[((next % m.beats.length) + m.beats.length) % m.beats.length] || 1, sub: 0, silent: false }, m.sound)
        next++
      }
    }
    const stopClick = makeTicker(tick); tick()
    run.current = { t0, from, sources, gains, tones, master, stopClick, count, ...extra }
  }
  const halt = useRef(() => {
    const r = run.current
    if (!r) return
    r.stopClick(); r.sources.forEach(s => { try { s.stop() } catch { /* not started */ } }); r.master.disconnect(); r.cap?.close(); r.mic?.close(); run.current = null
    if (alive.current) { setState('idle'); setLevel(0) }
  }).current
  // Another tool or screen takes over: a recording is kept, not thrown away.
  const finishing = useRef(() => {}), soFar = useRef(() => {})
  const leave = useRef(() => { if (run.current?.cap) finishing.current(); else halt() }).current
  useEffect(() => {
    if (state !== 'record') return
    const ask = (e: BeforeUnloadEvent) => { soFar.current(); e.preventDefault() }, away = () => { if (document.hidden) soFar.current() }
    addEventListener('beforeunload', ask); document.addEventListener('visibilitychange', away)
    return () => { removeEventListener('beforeunload', ask); document.removeEventListener('visibilitychange', away) }
  }, [state])
  // Mute, solo and volume act at once while playing.
  useEffect(() => { const r = run.current; if (r && p) { const t = audio().currentTime; r.master.gain.setTargetAtTime(p.master, t, 0.02); p.tracks.forEach(x => { r.gains.get(x.id)?.gain.setTargetAtTime(loudness(x, p.tracks), t, 0.02); r.tones.get(x.id)?.set(x) }) } }, [p])

  const play = () => {
    if (state !== 'idle' || !length) return
    takeOver(leave); audioMode('playback'); setError('')
    const from = pos >= length - 0.05 ? 0 : pos
    begin(from, 0, {}); setPos(from); setState('play')
  }
  /** What has been recorded so far, laid into its track. A redo that is cut short by leaving goes into a muted track of its own (`aside`), so the old part isn't lost. */
  const taken = (aside = false) => {
    const r = run.current, now = live.current.p
    if (!r?.cap || !r.armed || !now) return null
    const delay = (data.delay ?? 120) / 1000, rate = r.cap.rate, end = r.cap.until(), id = r.armed
    // What you played reached the app a little late, so it is moved back by the measured delay.
    const start = r.punch?.from ?? r.from, a = r.t0 + start - r.from + delay, z = r.punch ? Math.min(end, a + r.punch.to - start) : end
    const x = z > a ? r.cap.read(a, z) : new Float32Array(0)
    const t = now.tracks.find(t => t.id === id), old = sound.current.get(id)
    if (!t || x.length < rate * 0.2) return null
    const same = old && old.sampleRate === rate ? { start: t.start, x: old.getChannelData(0) } : null
    if (r.punch && !x.some(v => Math.abs(v) >= 0.005)) return null
    if (r.punch && aside) {
      const extra: Track = { ...t, id: newId(), name: `${t.name.slice(0, 32)} (redo)`, mute: true, solo: false, start, blob: wav([loud(x)], rate, 24) }
      return { id: extra.id, rate, x: loud(x), from: start, project: { ...now, tracks: [...now.tracks, extra] } }
    }
    const res = overdub(same, { start, x: r.punch && same ? matched(same.x, x, Math.round((start - same.start) * rate), rate) : loud(x) }, rate)
    return { id, rate, x: res.x, from: start, project: { ...now, tracks: now.tracks.map(t => (t.id === id ? { ...t, start: res.start, blob: wav([res.x], rate, 24) } : t)) } }
  }
  const finish = (left = false) => {
    if (!run.current) return
    const redo = run.current.punch, got = taken(left)
    halt(); release(leave)
    if (!got) { if (redo && !left) { setPos(redo.from); setError('Nothing was recorded, so the old part was kept. Check your microphone and try again.') } return }
    if (redo && !left) remember()
    const b = audio().createBuffer(1, got.x.length, got.rate)
    b.copyToChannel(got.x as Float32Array<ArrayBuffer>, 0); sound.current.set(got.id, b); setLoaded(n => n + 1)
    // Written now, not on the next draw: this screen may be closing.
    keep.current = live.current.p = got.project; setP(got.project); setPos(got.from); flush()
    if (left) say(redo ? 'Your unfinished redo is saved as a muted track' : 'Recording stopped and saved in Recorder')
    else if (redo) say('Part replaced. Undo brings the old one back.')
  }
  // The phone or browser may close the app without another word, so what is recorded so far is saved while it goes on.
  soFar.current = () => { const got = taken(true); if (got) store(got.project).catch(() => {}) }
  finishing.current = () => finish(true)
  const record = async () => {
    if (state === 'record') return finish()
    if (state === 'busy' || !p) return
    let id = p.tracks.some(t => t.id === arm) ? arm : p.tracks[0]?.id
    if (!id) { const t = make('bass'); edit(x => ({ ...x, tracks: [t] })); live.current.p = { ...p, tracks: [t] }; id = t.id }
    setArm(id); await listen(pos, click ? barOf(data.metro) : 0, { armed: id })
  }
  const listen = async (from: number, count: number, extra: Partial<Run>) => {
    takeOver(leave); halt(); setError(''); setState('busy')
    try {
      const mic = await openMic(), cap = await capture(mic)
      if (!alive.current) { cap.close(); mic.close(); return }
      begin(from, count, { mic, cap, ...extra }); setPos(from - count); setState('record')
    } catch (e) { setState('idle'); setError(micProblem(e)) }
  }
  /** Plays up to the chosen part, records over only that part, then stops. */
  const redo = (id: string, part: Range) => {
    if (state === 'record' || state === 'busy') return
    const plan = redoPlan(part.from, barOf(data.metro))
    void listen(plan.start, plan.count, { armed: id, punch: part })
  }
  useFrame(state === 'play' || state === 'record', () => {
    const r = run.current
    if (!r) return
    const c = audio(), t = c.currentTime - (c.outputLatency || 0) - r.t0 + r.from
    setPos(t)
    if (r.mic) {
      r.mic.analyser.getFloatTimeDomainData(small.current)
      let m = 0; for (const v of small.current) m = Math.max(m, Math.abs(v))
      setLevel(l => Math.max(m, l * 0.9))
      const part = r.punch
      if (part ? r.cap!.until() >= r.t0 + part.to - r.from + (data.delay ?? 120) / 1000 : t > LIMIT) finish()
    } else if (t >= (r.until ?? length + ring(live.current.p!.tracks))) { const end = r.until ? r.from : 0; halt(); release(leave); setPos(end) }
  })
  const pause = () => { if (state === 'record') finish(); else if (state === 'play') { const t = pos; halt(); release(leave); setPos(t) } }
  const seek = (t: number) => { const on = state === 'play'; if (state === 'record') return; if (on) halt(); setPos(t); if (on) { begin(t, 0, {}); setState('play') } }

  const playPart = () => {
    const from = Math.min(range.from, length), to = Math.min(range.to, length)
    halt(); takeOver(leave); audioMode('playback'); setError('')
    begin(from, 0, { until: to }); setPos(from); setState('play')
  }
  const lastTweak = useRef('')
  /** Keeps what was there, so the change can be taken back. */
  const remember = () => { lastTweak.current = ''; history.current = [...history.current.slice(-9), { tracks: live.current.p!.tracks, sound: new Map(sound.current) }] }
  const reshape = (ids: string[], f: (c: Clip, rate: number) => Clip | null, trim?: number) => {
    halt(); release(leave); remember()
    const next = live.current.p!.tracks.map(t => {
      const b = sound.current.get(t.id)
      if (!b || !ids.includes(t.id)) return t
      const out = f({ start: t.start, x: b.getChannelData(0) }, b.sampleRate)
      if (!out) { sound.current.delete(t.id); return { ...t, start: 0, blob: null } }
      const n = audio().createBuffer(1, out.x.length, b.sampleRate)
      n.copyToChannel(out.x as Float32Array<ArrayBuffer>, 0); sound.current.set(t.id, n)
      return { ...t, start: Math.max(0, out.start - (trim ?? 0)), blob: wav([out.x], b.sampleRate, 24) }
    })
    edit(x => ({ ...x, tracks: next })); setLoaded(n => n + 1); setPos(0)
    if (trim !== undefined) setRange({ from: 0, to: 1e9 })
  }
  /** Sliders report many steps, so a run of changes to one setting is one thing to undo. */
  const tweak = (ids: string[], c: Partial<Track>) => {
    const what = ids.join() + Object.keys(c).join()
    if (lastTweak.current !== what) { remember(); lastTweak.current = what }
    edit(x => ({ ...x, tracks: x.tracks.map(t => (ids.includes(t.id) ? { ...t, ...c } : t)) }))
  }
  const undo = () => {
    const h = history.current.pop()
    if (!h) return
    halt(); release(leave); lastTweak.current = ''; sound.current = h.sound
    edit(x => ({ ...x, tracks: h.tracks })); setLoaded(n => n + 1); setPos(0); setRange({ from: 0, to: 1e9 })
  }

  /** `final` also evens out the tracks and makes the result louder. The project stays as it is. */
  const mixdown = async (final = false) => {
    if (!p || !length) return
    setState('busy')
    try {
      const rate = audio().sampleRate, secs = length + ring(p.tracks), off = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), m = off.createGain(), lim = off.createDynamicsCompressor()
      m.gain.value = p.master; lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.002; m.connect(lim).connect(off.destination)
      const fx = room(off, m)
      const even = final ? evened(p.tracks.map(t => { const b = sound.current.get(t.id); return b && loudness(t, p.tracks) ? presence(b.getChannelData(0), b.sampleRate) : 0 })) : []
      const tracks = final ? p.tracks.map((t, i) => ({ ...t, volume: even[i] })) : p.tracks
      for (const t of tracks) { const b = sound.current.get(t.id); if (!b) continue; const s = off.createBufferSource(), g = off.createGain(); s.buffer = b; g.gain.value = loudness(t, tracks); s.connect(g).connect(shape(off, t, m, fx).into); s.start(t.start) }
      const out = await off.startRendering(), stereo = p.tracks.some(t => t.pan || t.reverb)
      const chans = stereo ? [out.getChannelData(0), out.getChannelData(1)] : [out.getChannelData(0)]
      await takes.put({ id: newId(), name: `${p.name} ${final ? 'final mix' : 'mix'}`, date: Date.now(), secs, blob: wav(final ? loudMix(chans, rate) : levelAll(chans), rate, 24), ...(band && { band }) }); say('Mix saved below'); void refresh()
    } catch { setError('The mix could not be saved. The device may be out of space.') }
    if (alive.current) setState('idle')
  }
  const relist = async () => { const l = (await projects.all()).filter(mine); if (alive.current) setAll(l); return l }
  const dropTrack = (t: Track) => {
    const id = p!.id, at = p!.tracks.indexOf(t), b = sound.current.get(t.id)
    const back = (x: Project): Project => ({ ...x, tracks: [...x.tracks.slice(0, at), t, ...x.tracks.slice(at)] })
    halt(); release(leave); sound.current.delete(t.id); edit(x => ({ ...x, tracks: x.tracks.filter(y => y.id !== t.id) }))
    return async () => {
      if (alive.current && live.current.p?.id === id) { if (b) sound.current.set(t.id, b); edit(back); setLoaded(n => n + 1); return }
      const x = (await projects.all()).find(x => x.id === id)
      if (x) await projects.put(back(x))
    }
  }
  const drop = async () => {
    const gone = keep.current ?? p!
    halt(); keep.current = null
    await projects.remove(p!.id)
    const l = await relist()
    if (l[0]) void open(l[0]); else { setP(null); setNone(true) }
    return async () => { await projects.put(gone); await relist(); if (alive.current) void open(gone) }
  }
  if (!p) return <section className="page wide">{none ? <div className="block"><h2>No band recordings yet</h2><p className="hint">Start a band in the Mixer, then tap Record everyone. Each member gets a track here.</p><div className="btns"><button onClick={() => go('band/mix')}>Open the Mixer</button></div></div> : <p className="hint">Opening your project…</p>}</section>
  const busy = state === 'record' || state === 'busy', part = run.current?.punch
  const status = state === 'busy' ? 'Opening the microphone…' : state !== 'record' || !part ? '' : pos < part.from ? `Get ready. Recording starts in ${Math.ceil(part.from - pos)}.` : 'Recording now. It stops by itself.'
  return (
    <section className="page wide">
      <div className="card head3">
        <div><small>Time counter</small><strong className={pos < 0 ? 'count' : ''}>{pos < 0 ? `-${Math.ceil(-pos / (60 / data.metro.bpm))}` : stamp(pos)}</strong></div>
        {band ? <div><small>Length</small><strong>{clock(length)}</strong></div> : <div><small>Tempo</small><strong>{data.metro.bpm} <em>BPM</em></strong></div>}
        <label><small>Master Vol.</small><input type="range" aria-label="Master volume" min={0} max={100} value={Math.round(p.master * 100)} style={{ '--fill': `${p.master * 100}%` } as React.CSSProperties} onChange={e => edit(x => ({ ...x, master: Number(e.target.value) / 100 }))} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {p.tracks.map(t => {
        const k = KINDS.find(k => k.id === t.kind)!, b = sound.current.get(t.id), hot = state === 'record' && run.current?.armed === t.id
        return <div className="track-card new" key={t.id} data-loaded={loaded}>
          <div className="trackhead"><Icon d={k.icon} /><input aria-label="Track name" value={t.name} maxLength={40} onChange={e => track(t.id, { name: e.target.value })} /></div>
          <div className="trackbtns"><button aria-pressed={t.mute} onClick={() => track(t.id, { mute: !t.mute })}>Mute</button><button aria-pressed={t.solo} onClick={() => track(t.id, { solo: !t.solo })}>Solo</button>
            {!band && <button className="arm" aria-pressed={arm === t.id} aria-label={`Record on ${t.name}`} disabled={busy} onClick={() => setArm(t.id)}><i /></button>}</div>
          <button className="lane" aria-label={`Move to a place in ${t.name}`} disabled={busy} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total) }}>
            {b ? picture(b.getChannelData(0), t.start, b.sampleRate, total).map((v, i) => <i key={i} style={{ height: `${Math.max(4, v * 100)}%`, opacity: v ? 1 : 0.35 }} />) : <span>{hot ? '' : !band && arm === t.id ? 'Ready to record here' : 'Empty'}</span>}
            {hot && <em style={{ left: `${((part ?? run.current!).from / total) * 100}%`, width: `${(Math.max(0, pos - (part ?? run.current!).from) / total) * 100}%`, opacity: 0.35 + Math.min(0.6, level) }} />}
            {editing && <u style={{ left: `${(Math.min(range.from, length) / total) * 100}%`, width: `${(Math.max(0, Math.min(range.to, length) - range.from) / total) * 100}%` }} />}
            <b style={{ left: `${(Math.max(0, pos) / total) * 100}%` }} />
          </button>
          <div className="between vol"><input type="range" aria-label={`${t.name} volume`} min={0} max={100} value={Math.round(t.volume * 100)} style={{ '--fill': `${t.volume * 100}%` } as React.CSSProperties} onChange={e => track(t.id, { volume: Number(e.target.value) / 100 })} />{!busy && <Delete label="✕" what={t.name} onDelete={() => dropTrack(t)} />}</div>
        </div>
      })}
      <div className={band ? 'btns new' : 'btns new five'}><button onClick={() => { projects.all().then(l => setAll(l.filter(mine))).catch(() => {}); setMenu(true) }} disabled={busy}>{p.name}</button><button disabled={busy || (!length && !editing)} aria-pressed={editing} onClick={() => setEditing(!editing)}>Edit</button><button disabled={busy || !length} onClick={() => void mixdown()}>Save mix</button><button disabled={busy || !length} onClick={() => void mixdown(true)}>Final mix</button>{!band && <button disabled={busy} onClick={() => setAdding(true)}>+ Add Track</button>}</div>
      {editing && length > 0 && <Editor tracks={p.tracks} length={length} range={range} onRange={setRange} onSound={reshape} onTrack={tweak} onPlay={playPart} onUndo={history.current.length ? undo : null} onRedo={redo} busy={busy} status={status} />}
      <p className="hint">{band ? 'Tap the name above to open another take.' : `${data.delay === null ? 'Tracks line up best after the sound delay check in Practice, Exercises. ' : ''}Use headphones, so the other tracks stay out of the new one.`}</p>
      {list.length > 0 && <h2>Mixes and takes</h2>}
      {list.map(t => <div className="card" key={t.id}>
        <input aria-label="Recording name" defaultValue={t.name} maxLength={60} onBlur={e => { const name = e.target.value.trim(); if (name && name !== t.name) void takes.put({ ...t, name }).then(refresh) }} />
        {url?.id === t.id && <audio src={url.src} controls autoPlay />}
        <div className="btns"><button disabled={busy} onClick={() => setUrl(url?.id === t.id ? null : { id: t.id, src: URL.createObjectURL(t.blob) })}>{url?.id === t.id ? 'Close player' : `Play ${clock(t.secs)}`}</button>
          <button onClick={async () => { if (!(await saveFile(`${t.name.replace(/[^\p{L}\d _-]+/gu, '')}.${t.blob.type.includes('mp4') ? 'm4a' : t.blob.type.includes('wav') ? 'wav' : 'webm'}`, t.blob))) say('The file was not saved.') }}>Save file</button>
          <Delete what={t.name} onDelete={async () => { await takes.remove(t.id); if (url?.id === t.id) setUrl(null); void refresh(); return () => takes.put(t).then(refresh) }} /></div>
      </div>)}
      <div className={band ? 'dock transport2 listen' : 'dock transport2'}>
        {(!band || state === 'record') && <button className={state === 'record' ? 'play rec live' : 'play rec'} aria-label={state === 'record' ? 'Stop recording' : 'Record'} disabled={state === 'busy'} onClick={() => void record()}><i /></button>}
        <button className="round" aria-label="Play" disabled={!length || state !== 'idle'} onClick={play}><Icon d={PLAY} /></button>
        <button className="round" aria-label="Pause" disabled={state !== 'play' && state !== 'record'} onClick={pause}><Icon d="M8 6v12M16 6v12" /></button>
        <button className="round" aria-label="Back to start" disabled={state === 'record'} onClick={() => seek(0)}><Icon d="M12 6v12l-8-6zM20 6v12l-8-6z" /></button>
        {!band && <span className="gap" />}
        {!band && <button className="clickbtn" role="switch" aria-checked={click} onClick={() => setClick(!click)}><small>Click</small>{click ? 'On' : 'Off'}</button>}
      </div>
      {adding && <Sheet menu title="Add Track" onClose={() => setAdding(false)}>{KINDS.map(k => <button key={k.id} className="rowmain kind" onClick={() => { const t = make(k.id, p.tracks.filter(t => t.kind === k.id).length); edit(x => ({ ...x, tracks: [...x.tracks, t] })); setArm(t.id); setAdding(false) }}><strong><Icon d={k.icon} />{k.name}</strong></button>)}</Sheet>}
      {menu && <Sheet menu title={band ? 'Band takes' : 'Projects'} onClose={() => setMenu(false)}>
        <label className="field"><span>{band ? 'Name of this take' : 'Name of this project'}</span><input value={p.name} maxLength={40} onChange={e => edit(x => ({ ...x, name: e.target.value }))} /></label>
        {band ? <Delete label="Delete this take" what={p.name} onDelete={drop} />
          : <button className="big" onClick={() => { const n = { ...fresh(), name: `Project ${all.length + 1}` }; void open(n); setMenu(false) }}>New project</button>}
        {all.filter(x => x.id !== p.id).map(x => <div className="row" key={x.id}><button className="rowmain" onClick={() => { void open(x); setMenu(false) }}><strong>{x.name}</strong><span>{x.tracks.length} {x.tracks.length === 1 ? 'track' : 'tracks'}</span></button><Delete what={x.name} onDelete={async () => { await projects.remove(x.id); await relist(); return () => projects.put(x).then(relist) }} /></div>)}
      </Sheet>}
    </section>
  )
}
