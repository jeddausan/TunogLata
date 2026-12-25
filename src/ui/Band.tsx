import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { bestOffset, merge, newCode, summary, wall, type Msg, type Stuff } from '../lib/band'
import { join, lead, type Link } from '../lib/link'
import { audio, openMic, capture, makeTicker, playClick } from '../lib/audio'
import { EARLY, countBeats, shownBeat, takeStart, type Count } from '../lib/countin'
import type { MetroConfig } from '../lib/rhythm'
import { transposeSheet } from '../lib/theory'
import { useWakeLock } from '../lib/wake'
import type { Song } from '../lib/store'
import { SheetText } from './Songbook'
import { Sheet, useStore } from './kit'
import { isLive, isTaping, livePeak, meterTake, watchInput } from '../lib/live'
import { canPickOutput, listInputs, listOutputs } from '../lib/input'
import type { Channel, Device, Devices } from '../lib/band'
import { LIMIT_SECS, collect, split, takeProject } from '../lib/mixer'
import { projects } from '../lib/files'
import { loud, wav } from '../lib/shift'
import { measure, total, verdict } from '../lib/echo'
import { mirror } from '../lib/remote'
import type { Fx } from '../lib/fx'

export interface Player extends Channel, Devices { name: string; sound: boolean; record: boolean; fx: Fx; level: number; lag: number | null; live: boolean }
export type Change = Partial<Channel & { fx: Fx; level: number }>

/** What the band needs from the metronome. Times are on the audio clock. */
export interface Click4Band {
  peek: () => { next: number; beat: number; bar: number; config: MetroConfig } | null
  start: () => void
  stop: () => void
  /** Play the leader's settings instead of this device's own; null goes back. */
  follow: (config: MetroConfig | null) => void
  /** While on, the metronome button leaves the click to the leader. */
  lock: (on: boolean) => void
  align: (at: number, beat: number, bar: number) => void
}

export interface Band {
  role: 'lead' | 'follow' | null; code: string; count: number; busy: boolean; error: string; bpm: number | null
  start: () => void; join: (code: string) => void; leave: () => void; sendStuff: () => void
  showSong: (song: Song | null) => void
  /** What a follower lets the leader do. */
  allowSound: boolean; allowRecord: boolean; setAllowSound: (on: boolean) => void; setAllowRecord: (on: boolean) => void
  recording: boolean
  /** The count-in beat being heard, or null. */
  counted: number | null
  /** The mixer: the others' channels, this device's own inputs and outputs, and band recording. */
  players: Record<string, Player>; peaks: Record<string, number>; change: (id: string, c: Change) => void
  sync: boolean; setSync: (on: boolean) => void
  devices: Devices; findDevices: () => Promise<void>
  waiting: string | null; record: () => void; saveNow: () => void
  tests: Record<string, string>; testing: boolean; testDelay: (id: string) => void
}
export const BandContext = createContext<Band>(null!)
export const useBand = () => useContext(BandContext)

export function BandProvider({ click, children }: { click: Click4Band; children: React.ReactNode }) {
  const { data, set, say } = useStore()
  const [role, setRole] = useState<Band['role']>(null)
  const [code, setCode] = useState('')
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bpm, setBpm] = useState<number | null>(null)
  const [sheet, setSheet] = useState<{ title: string; body: string } | null>(null)
  const [hidden, setHidden] = useState(false)
  const [offer, setOffer] = useState<Stuff | null>(null)
  const link = useRef<Link | null>(null)
  const clicks = useRef(click); clicks.current = click
  const song = useRef<{ title: string; body: string }>({ title: '', body: '' })
  const pings = useRef<{ a: number; b: number; c: number }[]>([])
  const playing = useRef(false)
  const shown = useRef('')
  const session = useRef(0)
  const [players, setPlayers] = useState<Record<string, Player>>({})
  const [peaks, setPeaks] = useState<Record<string, number>>({})
  const [devices, setDevices] = useState<Devices>({ inputs: [], outputs: canPickOutput() ? [] : null })
  const [sync, setSync] = useState(false)
  const [allowSound, setSound] = useState(false)
  const [allowRecord, setRecord] = useState(false)
  const [recording, setRecording] = useState(false)
  const [waiting, setWaiting] = useState<string | null>(null)
  const allow = useRef({ sound: false, record: false })
  const [counted, setCounted] = useState<number | null>(null)
  const endCount = useRef<(() => void) | null>(null)
  /** The follower's own sound, kept while the leader is changing it. */
  const own = useRef<({ fx: Fx; monitor: number } & Channel) | null>(null)
  const mine = useRef<{ id: string; started: number; done: (at: number) => Promise<Uint8Array | null> } | null>(null)
  const round = useRef<{ id: string; at: number; started: number; missed: string[]; names: Map<string, string>; parts: Map<string, Map<number, Uint8Array>>; got: Map<string, Uint8Array>; over: boolean } | null>(null)
  const myName = data.player.trim()

  const look = async () => {
    const [inputs, outputs]: [Device[], Device[]] = await Promise.all([listInputs(), listOutputs()])
    setDevices({ inputs, outputs: canPickOutput() ? outputs : null })
    return inputs.length
  }
  /** Browsers name the inputs only after the microphone has been allowed, so ask if they are unnamed. */
  const findDevices = async () => {
    if (await look()) return
    try { (await openMic()).close() } catch { return say('The microphone is blocked. Allow it in your browser’s site settings, then try again.') }
    if (!(await look())) say('No inputs were found. Plug one in and try again.')
  }
  useEffect(() => {
    const again = () => { void look().catch(() => {}) }
    again()
    navigator.mediaDevices?.addEventListener?.('devicechange', again)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', again)
  }, [allowSound, allowRecord])

  const restore = () => { if (own.current) { set(own.current); own.current = null } }

  /** Clicks and shows the count for a take that starts at `at`, a time on this device's clock. */
  const countIn = (at: number, { metro, click }: Count) => {
    endCount.current?.()
    const c = audio(), one = c.currentTime + (at - wall()) / 1000 + EARLY, out = c.createGain()
    out.gain.value = metro.volume; out.connect(c.destination)
    let done = c.currentTime - one
    const tick = () => {
      const now = c.currentTime - one
      if (click !== 'shown') {
        // What fell while the app was held up is skipped, not played late.
        for (const k of countBeats(metro, Math.max(done, now), now + 0.15, click === 'all')) playClick(c, out, { time: one + k.time, level: k.level, sub: 0, silent: false }, metro.sound)
        done = Math.max(done, now + 0.15)
      }
      setCounted(shownBeat(metro, now - (c.outputLatency || 0)))
      if (now > 0.2 && click !== 'all') endCount.current?.()
    }
    const stop = makeTicker(tick)
    endCount.current = () => { endCount.current = null; stop(); out.disconnect(); setCounted(null) }
    tick()
  }

  /** Records this device's input from `at`, a time on this device's clock. */
  const record = async (at: number) => {
    const c = audio(), t0 = c.currentTime + (at - wall()) / 1000, delay = (data.delay ?? 120) / 1000
    const mic = await openMic(), cap = await capture(mic)
    meterTake(mic.analyser)
    return async (end: number) => {
      const t1 = c.currentTime + (end - wall()) / 1000
      for (let i = 0; i < 80 && cap.until() < t1 + delay; i++) await new Promise(r => setTimeout(r, 50))
      // What was played reached the app a little late, so it is moved back by this device's measured delay.
      const x = cap.read(t0 + delay, Math.max(t0, Math.min(t1, t0 + LIMIT_SECS)) + delay)
      meterTake(null); cap.close(); mic.close()
      if (x.length <= cap.rate * 0.2) return null
      if (!x.some(v => Math.abs(v) >= 0.005)) say('Your microphone gave no sound. Check the input in the Band tab, and keep the app open while recording.')
      return new Uint8Array(await wav([loud(x)], cap.rate, 24).arrayBuffer())
    }
  }
  /** Keeps this device's own track in its Recorder, whether or not the leader gets it. */
  const keep = (x: Uint8Array, started: number) => {
    projects.put(takeProject([{ name: data.player.trim() || 'Me', wav: x }], started)).then(() => say('Your track is saved in Band, Recordings'), () => say('No space left on this device to save your track.'))
  }
  const startMine = (id: string, at: number) => {
    const ready = record(at)
    mine.current = { id, started: Date.now(), done: async end => (await ready)(end) }
    setRecording(true)
    return ready
  }
  /** `own` saves a copy here. The leader's track needs none when it goes into the band take. */
  const stopMine = async (at: number, own = true) => {
    const m = mine.current; mine.current = null; setRecording(false)
    const x = m ? await m.done(at).catch(() => null) : null
    if (x && own) keep(x, m!.started)
    return x
  }

  const saveRound = () => {
    const r = round.current
    if (!r) return
    round.current = null; setWaiting(null)
    const takes = [...r.got].map(([k, v]) => ({ name: r.names.get(k) ?? 'Player', wav: v }))
    if (!takes.length) return say('Nothing was recorded.')
    const gone = r.missed.length ? `. Not recorded: ${r.missed.join(', ')}` : ''
    projects.put(takeProject(takes, r.started)).then(() => say(`Saved ${takes.length} ${takes.length === 1 ? 'track' : 'tracks'} in Band, Recordings${gone}`), () => say('No space left on this device to save the take.'))
  }
  /** Saves once every expected take has arrived. */
  const check = () => {
    const r = round.current
    if (!r?.over) return
    const left = [...r.names].filter(([k]) => !r.got.has(k))
    if (!left.length) return saveRound()
    setWaiting(left.map(([k, n]) => { const p = r.parts.get(k); return p ? `${n} (${p.size} parts in)` : n }).join(', '))
  }
  const recordBand = async () => {
    const r = round.current
    if (r && !r.over) {
      const at = wall() + 300
      link.current?.send({ t: 'rec', id: r.id, on: false, at, count: null })
      endCount.current?.()
      // Stopped during the count-in: there is nothing to collect.
      if (at < r.at + 200) { round.current = null; await stopMine(at, false); return say('Recording cancelled') }
      r.over = true
      const me = await stopMine(at, false)
      if (me) r.got.set('me', me); else r.names.delete('me')
      return check()
    }
    if (r) return
    const id = newCode(), mode = data.bandCount, now = audio().currentTime
    const playing = mode === 'off' ? null : clicks.current.peek(), metro = playing?.config ?? data.metro
    const at = wall() + (mode === 'off' ? 1500 : (takeStart(playing, now, metro) - EARLY - now) * 1000)
    const count: Count | null = mode === 'off' ? null : { metro, click: playing ? 'shown' : mode }
    const names = new Map(Object.entries(players).filter(([, p]) => p.record).map(([k, p], i) => [k, p.name || `Player ${i + 2}`]))
    const missed = Object.values(players).filter(p => !p.record).map(p => p.name || 'A member')
    const next = { id, at, started: Date.now(), names, missed, parts: new Map(), got: new Map(), over: false }
    round.current = next
    link.current?.send({ t: 'rec', id, on: true, at, count })
    if (count) countIn(at, count)
    names.set('me', myName || 'Leader')
    try { await startMine(id, at) } catch { mine.current = null; setRecording(false); names.delete('me'); say('This device can’t use its microphone, so only the others are recording.') }
  }
  const recordRef = useRef(recordBand); recordRef.current = recordBand
  /** What the delay test found for each player. */
  const [tests, setTests] = useState<Record<string, string>>({})
  const [testing, setTesting] = useState(false)
  const testDelay = async (id: string) => {
    const l = link.current, at = session.current
    if (!l?.call || testing) return
    const show = (text: string) => { if (session.current === at) setTests(t => ({ ...t, [id]: text })) }
    setTesting(true); show('Testing… about 10 seconds.')
    try {
      const trip = await measure(audio(), out => l.call!(id, out))
      if (trip === null) show('The beeps didn’t come back clearly. Try again, and keep both apps open.')
      else { const r = total(trip, data.delay, players[id]?.lag ?? null); show(`About ${r.ms} ms from their instrument to your ears. ${verdict(r)}`) }
    } catch (e) { show((e as Error).message) }
    setTesting(false)
  }
  // A take stops by itself at the limit, so memory can't fill up.
  useEffect(() => {
    if (!recording || role !== 'lead') return
    const t = setTimeout(() => void recordRef.current(), (LIMIT_SECS + 2) * 1000)
    return () => clearTimeout(t)
  }, [recording, role])

  const leave = () => {
    session.current++
    link.current?.close(); link.current = null
    if (playing.current) clicks.current.stop()
    playing.current = false; clicks.current.follow(null); clicks.current.lock(false)
    endCount.current?.(); restore(); void stopMine(wall()); round.current = null; setWaiting(null); setPlayers({}); setPeaks({}); setSync(false); setTests({}); setTesting(false)
    allow.current = { sound: false, record: false }; setSound(false); setRecord(false)
    pings.current = []; song.current = { title: '', body: '' }; shown.current = ''
    setRole(null); setCode(''); setCount(0); setBpm(null); setSheet(null); setBusy(false)
  }
  useEffect(() => () => { session.current++; endCount.current?.(); link.current?.close() }, [])
  useWakeLock(!!role) // a locked screen would drop the connection

  /** What the leader's click is doing right now. */
  const beat = (): Msg | null => {
    const p = clicks.current.peek()
    const c = p ? audio() : null
    return { t: 'beat', playing: !!p, config: p?.config ?? data.metro, at: p ? wall() + (p.next - c!.currentTime) * 1000 : 0, beat: p?.beat ?? 0, bar: p?.bar ?? 0 }
  }
  const beatRef = useRef(beat); beatRef.current = beat

  const follow = (m: Msg) => {
    if (m.t === 'mix') {
      if (!allow.current.sound) return
      set(d => {
        own.current ??= { fx: d.fx, monitor: d.monitor, strip: d.strip, input: d.input, output: d.output }
        return { fx: m.fx, monitor: m.level, strip: m.strip, ...(m.input === null ? {} : { input: m.input }), ...(m.output === null ? {} : { output: m.output }) }
      })
    } else if (m.t === 'rec') {
      const at = m.at - bestOffset(pings.current.length ? pings.current : [{ a: 0, b: 0, c: 0 }])
      if (!m.on) endCount.current?.()
      else if (m.count) countIn(at, m.count) // everyone hears it, also those who aren't recorded
      if (m.on) {
        if (!allow.current.record) {
          say('The leader is recording, but not you. Switch on “Let the leader record me” for the next take.')
          return void link.current?.send({ t: 'none', id: m.id })
        }
        void startMine(m.id, at).catch(() => { mine.current = null; setRecording(false); link.current?.send({ t: 'none', id: m.id }) })
      } else if (mine.current?.id === m.id) {
        void stopMine(at).then(x => { if (!x) link.current?.send({ t: 'none', id: m.id }); else for (const p of split(m.id, x)) link.current?.send(p) })
      }
    } else if (m.t === 'pong') {
      pings.current = [...pings.current, { a: m.a, b: m.b, c: wall() }].slice(-8)
    } else if (m.t === 'song') {
      // The leader repeats the song for late joiners, so only a change brings it back after Close.
      const next = `${m.title}\n${m.body}`
      if (next !== shown.current) { shown.current = next; setSheet(m.title ? m : null); setHidden(false) }
    } else if (m.t === 'beat') {
      const was = playing.current
      if (!m.playing) { if (was) clicks.current.stop(); playing.current = false; setBpm(null); return }
      if (!pings.current.length) return // the clocks aren't compared yet
      clicks.current.follow(m.config); setBpm(m.config.bpm)
      if (!was) { playing.current = true; clicks.current.start() }
      const c = audio()
      clicks.current.align(c.currentTime + (m.at - bestOffset(pings.current) - wall()) / 1000, m.beat, m.bar)
    }
  }

  const followRef = useRef(follow); followRef.current = follow

  const open = async (as: 'lead' | 'follow', what: (mine: () => boolean) => Promise<Link>) => {
    leave()
    const id = session.current, mine = () => session.current === id
    setBusy(true); setError('')
    try {
      const l = await what(mine)
      if (!mine()) return l.close()
      link.current = l; setCode(l.code); setRole(as); setBusy(false); clicks.current.lock(as === 'follow')
      return true
    } catch (e) { if (mine()) { setBusy(false); setError((e as Error).message); return false } }
  }
  const start = () => { void open('lead', mine => lead({
    message: (m, reply, from) => {
      if (!mine()) return
      if (m.t === 'me') { const { t: _, ...player } = m; setPlayers(p => ({ ...p, [from]: player })) }
      if (m.t === 'peak') setPeaks(p => ({ ...p, [from]: m.db }))
      const r = round.current
      if (r && m.t === 'part' && m.id === r.id && r.names.has(from)) {
        const box = r.parts.get(from) ?? new Map(); r.parts.set(from, box)
        const whole = collect(box, m); if (whole) r.got.set(from, whole)
        check()
      }
      if (r && m.t === 'none' && m.id === r.id) { const who = r.names.get(from); if (who) { r.missed.push(who); r.names.delete(from); say(`${who} couldn’t record. Check their microphone.`) } check() }
      if (m.t === 'ping') { reply({ t: 'pong', a: m.a, b: wall() }); if (song.current.title) reply({ t: 'song', ...song.current }) }
      if (m.t === 'stuff') setOffer(m)
    },
    count: (n, ids) => {
      if (!mine()) return
      setCount(n); setPlayers(p => Object.fromEntries(Object.entries(p).filter(([k]) => ids.includes(k))))
      const r = round.current
      if (r) { for (const k of r.names.keys()) if (k !== 'me' && !ids.includes(k) && !r.got.has(k)) r.names.delete(k); check() }
    },
    lost: () => {},
  })) }
  const joinBand = (typed: string) => {
    audio() // iPhone only allows sound that starts from a tap, and this is the tap
    void enter(typed)
  }
  /** `had` is what was allowed before the connection dropped, and `tries` how often to try again. */
  const enter = async (typed: string, had?: { sound: boolean; record: boolean }, tries = 0) => {
    const ok = await open('follow', mine => join(typed, {
      message: m => { if (!mine()) return; if (m.t === 'stuff') setOffer(m); else followRef.current(m) },
      echo: () => mirror(audio()),
      count: () => {},
      lost: () => {
        if (!mine()) return
        const allowed = { ...allow.current }
        leave(); say('Connection lost. Getting you back into the band…')
        void enter(typed, allowed, 12)
      },
    }))
    if (ok && had) { allow.current = { ...had }; setSound(had.sound); setRecord(had.record); say('Back in the band') }
    if (ok !== false || !had) return
    setError('')
    if (tries <= 1) return say('The band ended or the connection dropped. Join again with the code.')
    const at = session.current
    await new Promise(r => setTimeout(r, 8000))
    if (session.current === at) void enter(typed, had, tries - 1)
  }

  // Followers tell the leader who they are whenever that changes, and every few seconds.
  useEffect(() => {
    if (role !== 'follow') return
    const tell = () => link.current?.send({ t: 'me', name: myName, sound: allowSound, record: allowRecord, fx: data.fx, level: data.monitor, lag: data.delay, live: isLive(), strip: data.strip, input: data.input, output: data.output, ...devices })
    tell()
    const id = setInterval(tell, 3000)
    return () => clearInterval(id)
  }, [role, myName, allowSound, allowRecord, data.fx, data.monitor, data.delay, data.strip, data.input, data.output, devices])
  // A member who may be recorded has a working meter before the take, on every screen.
  useInputMeter(role === 'follow' && allowRecord)
  // Followers also send how loud their instrument is, for the leader's meters.
  useEffect(() => {
    if (role !== 'follow') return
    // Sampled often and sent as the loudest of each quarter second, so short notes still show.
    let was = false, top = -100, n = 0
    const id = setInterval(() => {
      // Levels go to the leader only from a member who is listening, recording or has said yes to being recorded.
      const on = isLive() || isTaping() || allow.current.record
      if (on) top = Math.max(top, livePeak())
      if (++n % 5) return
      if (on || was) link.current?.send({ t: 'peak', db: top })
      was = on || top > -100; top = -100 // so the last thing sent is silence
    }, 50)
    return () => clearInterval(id)
  }, [role])
  // "Keep everyone on my sound"
  useEffect(() => {
    if (role === 'lead' && sync) link.current?.send({ t: 'mix', fx: data.fx, level: data.monitor, strip: { ...data.strip, mute: false, solo: false, held: false }, input: null, output: null })
  }, [role, sync, data.fx, data.monitor, data.strip, count])

  // Solo lasts only as long as the band does.
  useEffect(() => { if (!role && (data.strip.solo || data.strip.held)) set({ strip: { ...data.strip, solo: false, held: false } }) }, [role, data.strip])

  // The leader repeats its next beat; followers keep comparing clocks.
  useEffect(() => {
    if (!role) return
    let sent = 0
    const tick = () => {
      if (role === 'lead') link.current?.send(beatRef.current()!)
      else if (sent++ < 5 || sent % 10 === 0) link.current?.send({ t: 'ping', a: wall() })
    }
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [role])

  const band: Band = {
    role, code, count, busy, error, bpm,
    start, join: joinBand, leave,
    sendStuff: () => {
      const stuff = { songs: data.songs, setlists: data.setlists, grooves: data.grooves }
      if (!summary(stuff)) return say('There are no songs, setlists or grooves to send yet.')
      link.current?.send({ t: 'stuff', ...stuff }); say(`Sent ${summary(stuff)}`)
    },
    allowSound, allowRecord, recording, counted,
    players, peaks, sync, setSync, devices, findDevices, waiting, tests, testing,
    change: (id, c) => {
      const p = players[id]
      if (!p) return
      const next = { ...p, ...c }
      if (c.fx || c.level !== undefined || c.strip) setSync(false)
      setPlayers(all => ({ ...all, [id]: next }))
      link.current?.send({ t: 'mix', fx: next.fx, level: next.level, strip: next.strip, input: c.input ?? null, output: c.output ?? null }, id)
    },
    record: () => void recordBand(), saveNow: saveRound, testDelay: id => void testDelay(id),
    setAllowSound: on => { allow.current.sound = on; setSound(on); if (!on) restore() },
    setAllowRecord: on => {
      allow.current.record = on; setRecord(on)
      if (!on) { void stopMine(wall()); return }
      // Ask for the microphone now, while the player is looking at the screen.
      openMic().then(m => m.close(), () => { allow.current.record = false; setRecord(false); say('Allow the microphone first, then switch this on again.') })
    },
    showSong: s => {
      if (role !== 'lead') return
      song.current = { title: s?.title ?? '', body: s ? transposeSheet(s.body, s.shift) : '' }
      link.current?.send({ t: 'song', ...song.current })
    },
  }

  const incoming = offer && merge(data, offer)
  const popups = <>
    {sheet && !hidden && <Sheet title={sheet.title} onClose={() => setHidden(true)}><div className="bandsheet"><SheetText text={sheet.body} /></div></Sheet>}
    {incoming && <Sheet title="Add what was sent?" onClose={() => setOffer(null)}>
      {summary(incoming.added)
        ? <><p>Another device sent {summary(incoming.added)} you don’t have. Nothing of yours is replaced.</p>
          <div className="btns"><button onClick={() => { set(incoming.patch); setOffer(null); say('Added') }}>Add</button><button className="quiet" onClick={() => setOffer(null)}>No thanks</button></div></>
        : <><p>You already have everything that was sent.</p><button onClick={() => setOffer(null)}>OK</button></>}
    </Sheet>}
  </>
  return <BandContext.Provider value={band}>{children}{popups}</BandContext.Provider>
}

/** Shown in the header while devices are connected. */
export function BandChip({ onOpen }: { onOpen: () => void }) {
  const band = useBand()
  if (!band.role) return null
  return <button className="stopclick" onClick={onOpen}>{band.counted ? `Get ready ${band.counted}` : band.recording ? 'Recording' : band.role === 'lead' ? `Band ${band.code}` : band.bpm ? `Band ${band.bpm} bpm` : 'In a band'}</button>
}


/** Keeps the peak meter listening while `on` and the app is in front. */
export function useInputMeter(on: boolean) {
  useEffect(() => {
    if (!on) return
    let stop: (() => void) | null = null
    const see = () => { if (document.visibilityState === 'visible') stop ??= watchInput(); else { stop?.(); stop = null } }
    const wake = () => { audio() } // some phones only start listening after a tap
    see()
    document.addEventListener('visibilitychange', see)
    document.addEventListener('pointerdown', wake)
    return () => { document.removeEventListener('visibilitychange', see); document.removeEventListener('pointerdown', wake); stop?.() }
  }, [on])
}
