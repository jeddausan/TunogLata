import { useEffect, useMemo, useRef, useState } from 'react'
import { audio, capture, micProblem, openMic, release, startSteps, takeOver, type Capture, type Mic } from '../lib/audio'
import { findNotes, placeOnNeck, toGrid, type Heard } from '../lib/notes'
import { detectPitch } from '../lib/pitch'
import { freqToMidi, noteName, octave } from '../lib/music'
import { tab, type TabNote } from '../lib/theory'
import { bass, channel, drum } from '../lib/synth'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Seg, Stepper, Toggle, clock, useFrame, useStore } from './kit'
import { useTuning } from './Fretboard'

const LIMIT = 90
interface Take { notes: Heard[]; /** Time of bar 1 in the take, if there was a click. */ bar1: number | null }
type Layout = 'order' | '8' | '16'

export function BassTab() {
  const { data, set, say } = useStore()
  const tuning = useTuning()
  const [state, setState] = useState<'idle' | 'opening' | 'count' | 'on' | 'work'>('idle')
  const [click, setClick] = useState(true)
  const [bpm, setBpm] = useState(90)
  const [layout, setLayout] = useState<Layout>('8')
  const [take, setTake] = useState<Take | null>(null)
  const [note, setNote] = useState<number | null>(null)
  const [secs, setSecs] = useState(0)
  const [beat, setBeat] = useState(1)
  const [error, setError] = useState('')
  const [hearing, setHearing] = useState(false)
  const rec = useRef<{ mic: Mic; cap: Capture; steps: ReturnType<typeof startSteps> | null; from: number; bar1: number | null } | null>(null)
  const sound = useRef<GainNode | null>(null)
  const buf = useRef(new Float32Array(16384))
  const seen = useRef(0)
  const alive = useRef(true)
  const busy = state !== 'idle'
  useWakeLock(state === 'on' || state === 'count')

  const stop = useRef(() => {
    const r = rec.current
    if (r) { r.steps?.stop(); r.cap.close(); r.mic.close(); rec.current = null }
    sound.current?.disconnect(); sound.current = null
    if (alive.current) { setState('idle'); setHearing(false); setNote(null) }
  }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); release(stop) } }, [stop])

  const start = async () => {
    takeOver(stop); stop(); setError(''); setState('opening')
    try {
      const mic = await openMic(), cap = await capture(mic)
      if (!alive.current) { cap.close(); mic.close(); return }
      const r = { mic, cap, steps: null as ReturnType<typeof startSteps> | null, from: audio().currentTime, bar1: null as number | null }
      rec.current = r; setTake(null); setSecs(0); setBeat(1)
      if (click) {
        const out = channel(0.8), tempo = bpm
        setState('count')
        const s = startSteps(() => tempo, (bar, step, t0) => {
          if (step % 4 === 0) drum(bar === 0 ? 'clap' : 'hat', t0 + (step * 15) / tempo, out)
          if (bar === 1 && step === 0) { r.bar1 = t0; r.from = t0 - 0.25 }
        }, 'keep')
        r.steps = { ...s, stop: () => { s.stop(); out.disconnect() } }
      } else setState('on')
    } catch (e) { setError(micProblem(e)); stop() }
  }
  const finish = () => {
    const r = rec.current
    if (!r) return
    if (state === 'count') return stop()
    const x = r.cap.read(r.from, r.cap.until()), rate = r.cap.rate
    const bar1 = r.bar1 === null ? null : r.bar1 - r.from
    stop(); release(stop); setState('work')
    // Let the screen update before the heavy part.
    setTimeout(() => {
      const notes = findNotes(x, rate, data.a4)
      if (!alive.current) return
      setState('idle'); setTake({ notes, bar1 }); setLayout(bar1 === null ? 'order' : l => (l === 'order' ? '8' : l))
      if (!notes.length) setError('No clear notes were heard. Play one note at a time, closer to the phone, or turn your amp up.')
    }, 60)
  }
  useFrame(state === 'on' || state === 'count', () => {
    const r = rec.current, now = audio().currentTime
    if (!r) return
    if (state === 'count') {
      const at = r.steps?.at()
      if (at && at.bar === 0 && Math.floor(at.step / 4) + 1 !== beat) setBeat(Math.floor(at.step / 4) + 1)
      if (at && at.bar > 0) setState('on')
      return
    }
    const s = now - (r.bar1 ?? r.from)
    if (Math.floor(s) !== Math.floor(secs)) setSecs(s)
    if (s > LIMIT) return finish()
    if (now - seen.current < 0.08) return
    seen.current = now
    r.mic.analyser.getFloatTimeDomainData(buf.current)
    const p = detectPitch(buf.current.subarray(8192), r.mic.rate)
    const m = p && p.freq < 700 ? Math.round(freqToMidi(p.freq, data.a4)) : null
    if (m !== note) setNote(m)
  })

  const rows = useMemo(() => {
    if (!take?.notes.length) return null
    const names = tuning.notes.map(n => noteName(n).replace('♭', 'b').replace('♯', '#'))
    let list: (Heard | null)[] = take.notes
    if (layout !== 'order') {
      const per = Number(layout) as 8 | 16, step = 240 / bpm / per
      const first = take.notes[0].start
      // With a measured delay the beat is known. Otherwise line up on the first note.
      const guess = take.bar1 === null ? first : take.bar1 + (data.delay ?? 120) / 1000
      const origin = take.bar1 !== null && data.delay !== null ? guess : first - Math.max(0, Math.round((first - guess) / step)) * step
      list = toGrid(take.notes, bpm, per, origin)
    }
    const spots = placeOnNeck(list.filter(n => n !== null).map(n => n.midi), tuning.notes)
    let k = 0, lost = 0
    const cells: TabNote[] = list.map(n => { if (!n) return null; const s = spots[k++]; if (!s) lost++; return s })
    const out: string[] = []
    for (let i = 0; i < cells.length; i += 16) out.push(tab(cells.slice(i, i + 16), layout === '8' ? 8 : 16, names))
    return { out, lost }
  }, [take, layout, bpm, tuning, data.delay])

  const hear = () => {
    if (hearing) return stop()
    takeOver(stop)
    const out = channel(), t0 = audio().currentTime + 0.1, first = take!.notes[0].start
    sound.current = out
    for (const n of take!.notes) bass(n.midi, t0 + n.start - first, n.end - n.start, out)
    setHearing(true)
    const last = take!.notes[take!.notes.length - 1]
    setTimeout(() => { if (sound.current === out) stop() }, (last.end - first + 0.4) * 1000)
  }
  const keep = () => {
    set(d => ({ songs: [...d.songs, { id: newId(), title: `Bassline, ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`, artist: '', bpm: layout === 'order' ? 0 : bpm, shift: 0, key: '', body: rows!.out.join('\n\n') }] }))
    say('Added to your songbook')
  }

  return (
    <section className="page">
      <div className="found">
        <span>{state === 'on' ? `Recording ${clock(secs)}` : state === 'count' ? 'Count-in' : state === 'work' ? 'Working out the notes…' : 'Bassline to tab'}</span>
        <strong className={note === null && state !== 'count' ? 'none' : ''}>{state === 'count' ? beat : note === null ? '–' : <>{noteName(note)}<small>{octave(note)}</small></>}</strong>
        <p>{state === 'on' ? 'Play one note at a time.' : state === 'count' ? 'Start playing after 4.' : 'Play a line and get it written as tab.'}</p>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {rows && <>
        <h2>Your tab</h2>
        <div className="inset">{rows.out.map((t, i) => <div className="tabbox" key={i}><pre className="tab">{t}</pre></div>)}</div>
        {rows.lost > 0 && <p className="hint">{rows.lost} {rows.lost === 1 ? 'note is' : 'notes are'} outside the range of your tuning and left out.</p>}
        <div className="btns"><button onClick={hear}>{hearing ? 'Stop' : 'Hear it'}</button><button onClick={keep}>Save to songbook</button></div>
        <h2>Layout</h2>
        <Seg label="Layout" value={layout} options={[{ id: 'order', name: 'Notes only' }, { id: '8', name: '8th notes' }, { id: '16', name: '16th notes' }]} onChange={setLayout} />
        <p className="hint">{layout === 'order' ? 'Notes in the order you played them, without rhythm.' : 'Each step is one ' + (layout === '8' ? 'eighth' : 'sixteenth') + ' note. Change the tempo below if the rhythm looks wrong.'}</p>
      </>}
      <h2>Before you record</h2>
      <Toggle label="Click and count-in" on={click} onChange={v => !busy && setClick(v)} />
      <Stepper label="Tempo" unit=" bpm" value={bpm} min={40} max={200} step={2} onChange={v => !busy && setBpm(v)} />
      <p className="hint">Tab uses your tuning: {tuning.group}, {tuning.name}. Up to {LIMIT} seconds. Headphones keep the click out of the recording.</p>
      <div className="dock"><button className={state === 'on' || state === 'count' ? 'big live' : 'big'} disabled={state === 'opening' || state === 'work'} onClick={() => (state === 'idle' ? void start() : finish())}>{state === 'on' ? 'Stop and make tab' : state === 'count' ? 'Cancel' : state === 'work' ? 'Working…' : take ? 'Record again' : 'Record a bassline'}</button></div>
    </section>
  )
}
