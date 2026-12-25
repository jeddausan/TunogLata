import { useEffect, useRef, useState } from 'react'
import { audio, release, startSteps, takeOver } from '../lib/audio'
import { bass, channel, drum, keys } from '../lib/synth'
import { ROWS, STYLES, bassRoot, fitToChord, stepTime } from '../lib/styles'
import { parseProgression, transposeSheet, DEGREES, type Chord } from '../lib/theory'
import { NOTE_NAMES } from '../lib/music'
import { newId, type BackingSetup } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, Pick, SaveAs, Stepper, Toggle, useFrame, useStore } from './kit'
import { Neck } from './Neck'
import { useTuning } from './Fretboard'

const IDEAS = [
  ['Four-chord pop', '| G | D | Em | C |'], ['12-bar blues in A', '| A7 | A7 | A7 | A7 |\n| D7 | D7 | A7 | A7 |\n| E7 | D7 | A7 | E7 |'],
  ['Jazz 2-5-1', '| Dm7 | G7 | Cmaj7 | Cmaj7 |'], ['Minor groove', '| Am7 | Am7 | Dm7 | Em7 |'], ['Gospel walk-up', '| C | C/E | F | G7sus4 G7 |'], ['One-chord funk', '| E7 |'],
] as const

/** The chord sounding at a step, when a bar holds 1, 2 or 4 chords. */
const chordAt = (bar: Chord[], step: number) => bar[Math.floor((step * bar.length) / 16)]
const voicing = (c: Chord) => c.notes.slice(0, 4).map(n => 53 + ((n - 5 + 12) % 12))

export function Backing() {
  const { data, set, say } = useStore()
  const b = data.backing
  const tuning = useTuning()
  const change = (c: Partial<BackingSetup>) => set(d => ({ backing: { ...d.backing, ...c } }))
  const { bars, bad } = parseProgression(b.text)
  const live = useRef({ b, bars })
  live.current = { b, bars }
  const [pos, setPos] = useState<{ bar: number; step: number } | null>(null)
  const [playing, setPlaying] = useState(false)
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  useWakeLock(playing)
  const stop = useRef(() => { run.current?.stop(); run.current = null; setPlaying(false); setPos(null) }).current
  useEffect(() => () => { stop(); release(stop) }, [stop])
  useEffect(() => { if (!bars.length) stop() }, [bars.length, stop])
  const toggle = () => {
    if (playing) return stop()
    takeOver(stop)
    const out = channel()
    const r = startSteps(() => live.current.b.bpm, (bar, s, t0) => {
      const { b, bars } = live.current
      if (!bars.length) return
      const bpm = run.current?.tempo() ?? b.bpm, st = STYLES.find(x => x.id === b.style)!
      const t = t0 + stepTime(s, bpm, st.groove.swing), sec = 15 / bpm
      // One bar of count-in, then the progression loops.
      if (bar === 0) { if (s % 4 === 0) drum('clap', t, out); return }
      const chords = bars[(bar - 1) % bars.length], c = chordAt(chords, s)
      if (b.drums) for (const row of ROWS) if (st.groove.drums[row.id][s]) drum(row.id, t, out)
      const changes = s > 0 && c !== chordAt(chords, s - 1)
      if (b.keys && (st.keys.includes(s) || changes)) {
        const next = [...st.keys, 16].find(k => k > s)!
        keys(voicing(c), t, Math.max(0.3, Math.min(next - s, 8) * sec * 1.1), out, 1.3)
      }
      if (b.bass) {
        const n = st.groove.bass[s]
        if (n !== null || changes) {
          let hold = 1
          while (s + hold < 16 && st.groove.bass[s + hold] === null && hold < 8) hold++
          let note = bassRoot(changes || !n ? c.bass : c.root) + (changes || n === null ? 0 : fitToChord(n, c))
          if (st.id === 'walking' && s === 12) {
            // Lead into the next chord from a half step away.
            const next = bassRoot(chordAt(bars[bar % bars.length], 0).bass)
            note = next + (note > next ? 1 : -1)
          }
          bass(Math.max(28, note), t, hold * sec * 0.95, out, 1, st.groove.slap && (n ?? 0) >= 10)
        }
      }
    })
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  useFrame(playing, () => { const a = run.current?.at(); if (a && (a.step !== pos?.step || a.bar !== pos?.bar)) setPos(a) })

  const at = pos && pos.bar > 0 && bars.length ? (pos.bar - 1) % bars.length : -1
  const now = at >= 0 ? chordAt(bars[at], pos!.step) : bars[0]?.[0]
  const next = at >= 0 ? (() => { for (let s = pos!.step; s < 16; s++) if (chordAt(bars[at], s) !== now) return chordAt(bars[at], s); return bars[(at + 1) % bars.length][0] })() : null
  let nth = 0
  // Long songs scroll inside their own box and follow the music.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { const box = list.current, row = box?.children[at] as HTMLElement | undefined; if (row) box!.scrollTo({ top: row.offsetTop - box!.clientHeight / 2 + row.clientHeight / 2, behavior: 'smooth' }) }, [at])

  return (
    <section className="page split">
      <div className="col">
      <div className="nowchord"><strong>{playing && pos?.bar === 0 ? Math.floor(pos.step / 4) + 1 : now?.name ?? '–'}</strong><span>{playing && pos?.bar === 0 ? 'Count-in' : next ? `Next: ${next.name}` : 'Press play and jam along'}</span></div>
      <div className="bars" ref={list}>{bars.map((bar, i) => <div key={i} className={at === i ? 'now' : ''}>{bar.map((c, k) => <span key={k + '-' + nth++}>{c.name}</span>)}</div>)}</div>
      <div className="dock"><button className={playing ? 'big live' : 'big'} disabled={!bars.length} onClick={toggle}>{playing ? 'Stop' : 'Play backing track'}</button></div>
      <label className="field new"><span>Chords, with a | between bars</span><textarea rows={3} spellCheck={false} autoCapitalize="off" value={b.text} onChange={e => change({ text: e.target.value })} /></label>
      {bad.length > 0 && <p className="error" role="alert">Can’t read: {bad.join(', ')}. Try names like Am7, F#, Bb or C/E.</p>}
      <div className="btns"><button onClick={() => change({ text: transposeSheet(b.text, -1) })}>Key down</button><button onClick={() => change({ text: transposeSheet(b.text, 1) })}>Key up</button></div>
      <Pick start label="Style" value={b.style} onChange={style => change({ style, bpm: STYLES.find(s => s.id === style)!.bpm })}>{STYLES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Pick>
      <Stepper label="Tempo" unit=" bpm" value={b.bpm} min={40} max={240} step={2} onChange={bpm => change({ bpm })} />
      </div>
      <div className="col">
      <div className="block"><h2>Band</h2>
      <Toggle label="Drums" on={b.drums} onChange={drums => change({ drums })} />
      <Toggle label="Chords" on={b.keys} onChange={keys => change({ keys })} />
      <Toggle label="Bass (turn off to play it yourself)" on={b.bass} onChange={bass => change({ bass })} /></div>
      {now && <div className="block"><h2>Notes that fit {now.name}</h2>
        <Neck key={String(data.lefty)} notes={tuning.notes} frets={12} lefty={data.lefty} onTap={() => {}} dot={m => { const d = (m - now.root + 120) % 12; return now.notes.includes(m % 12) ? { text: d ? DEGREES[d] : NOTE_NAMES[now.root], root: !d } : null }} /></div>}
      <div className="block"><h2>Ideas</h2>
      <div className="chips">{IDEAS.map(([n, text]) => <button key={n} onClick={() => change({ text })}>{n}</button>)}</div></div>
      <div className="block"><h2>Saved backing tracks</h2>
      {data.backings.map(x => <div className="row" key={x.id}><button className="rowmain" onClick={() => { set({ backing: x.setup }); say(`Loaded ${x.name}`) }}><strong>{x.name}</strong><span>{x.setup.bpm} bpm, {STYLES.find(s => s.id === x.setup.style)!.name}</span></button><Delete what={x.name} onDelete={() => set(d => ({ backings: d.backings.filter(y => y.id !== x.id) }))} /></div>)}
      <SaveAs label="Name this backing track" onSave={name => set(d => ({ backings: [...d.backings, { id: newId(), name, setup: d.backing }] }))} /></div>
      </div>
    </section>
  )
}
