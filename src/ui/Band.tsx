import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { bestOffset, merge, readMsg, summary, wall, type Msg, type Stuff } from '../lib/band'
import { join, lead, type Link } from '../lib/link'
import { audio } from '../lib/audio'
import type { MetroConfig } from '../lib/rhythm'
import { transposeSheet } from '../lib/theory'
import { useWakeLock } from '../lib/wake'
import type { Song } from '../lib/store'
import { SheetText } from './Songbook'
import { Sheet, useStore } from './kit'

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

  const leave = () => {
    session.current++
    link.current?.close(); link.current = null
    if (playing.current) clicks.current.stop()
    playing.current = false; clicks.current.follow(null); clicks.current.lock(false)
    pings.current = []; song.current = { title: '', body: '' }; shown.current = ''
    setRole(null); setCode(''); setCount(0); setBpm(null); setSheet(null); setBusy(false)
  }
  useEffect(() => () => { session.current++; link.current?.close() }, [])
  useWakeLock(!!role) // a locked screen would drop the connection

  /** What the leader's click is doing right now. */
  const beat = (): Msg | null => {
    const p = clicks.current.peek()
    const c = p ? audio() : null
    return { t: 'beat', playing: !!p, config: p?.config ?? data.metro, at: p ? wall() + (p.next - c!.currentTime) * 1000 : 0, beat: p?.beat ?? 0, bar: p?.bar ?? 0 }
  }
  const beatRef = useRef(beat); beatRef.current = beat

  const follow = (m: Msg) => {
    if (m.t === 'pong') {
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

  const open = async (as: 'lead' | 'follow', what: (mine: () => boolean) => Promise<Link>) => {
    leave()
    const id = session.current, mine = () => session.current === id
    setBusy(true); setError('')
    try {
      const l = await what(mine)
      if (!mine()) return l.close()
      link.current = l; setCode(l.code); setRole(as); setBusy(false); clicks.current.lock(as === 'follow')
    } catch (e) { if (mine()) { setBusy(false); setError((e as Error).message) } }
  }
  const start = () => { void open('lead', mine => lead({
    message: (m, reply) => {
      if (!mine()) return
      if (m.t === 'ping') { reply({ t: 'pong', a: m.a, b: wall() }); if (song.current.title) reply({ t: 'song', ...song.current }) }
      if (m.t === 'stuff') setOffer(m)
    },
    count: n => { if (mine()) setCount(n) },
    lost: () => {},
  })) }
  const joinBand = (typed: string) => {
    audio() // iPhone only allows sound that starts from a tap, and this is the tap
    void open('follow', mine => join(typed, {
      message: m => { if (!mine()) return; if (m.t === 'stuff') setOffer(m); else follow(m) },
      count: () => {},
      lost: () => { if (mine()) { leave(); say('The band ended or the connection dropped.') } },
    }))
  }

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
  return <button className="stopclick" onClick={onOpen}>{band.role === 'lead' ? `Band ${band.code}` : band.bpm ? `Band ${band.bpm} bpm` : 'In a band'}</button>
}

/** The Settings section. */
export function PlayTogether() {
  const band = useBand()
  const [typed, setTyped] = useState('')
  return (
    <div className="group"><h3>Play together</h3>
      {!band.role ? <>
        <p>Share your metronome, the song on screen, and your songs with other devices.</p>
        <button disabled={band.busy} onClick={band.start}>Start a band</button>
        <form className="searchbar" onSubmit={e => { e.preventDefault(); if (typed.length === 6) band.join(typed) }}>
          <input inputMode="numeric" aria-label="6-digit code" placeholder="6-digit code" value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          <button className="alt" disabled={band.busy || typed.length !== 6}>Join</button>
        </form>
        {band.busy && <p className="hint" role="status">Connecting…</p>}
      </> : <>
        {band.role === 'lead' ? <>
          <p className="bandcode">{band.code}</p>
          <p>Type this code on the other devices. {band.count === 1 ? '1 device has joined.' : `${band.count} devices have joined.`}</p>
        </> : <p>Following band {band.code}. The leader controls the click.</p>}
        <div className="btns"><button disabled={band.role === 'lead' && !band.count} onClick={band.sendStuff}>Send my stuff</button><button className="quiet" onClick={band.leave}>{band.role === 'lead' ? 'End the band' : 'Leave'}</button></div>
      </>}
      {band.error && <p className="error" role="alert">{band.error}</p>}
    </div>
  )
}
