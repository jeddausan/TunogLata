import { useEffect, useRef, useState } from 'react'
import { NOTE_NAMES, TUNINGS } from '../lib/music'
import { spell, spellIn } from '../lib/harmony'
import { ARPEGGIOS, DEGREES, SCALES } from '../lib/theory'
import { VOICINGS, chordLabel, findShape, fingers, isMinor, keyChords, type VoicingId } from '../lib/voicing'
import { audio, release, startSteps, takeOver } from '../lib/audio'
import { bassRoot } from '../lib/styles'
import { bass, channel, drum, keys, mix, pluck } from '../lib/synth'
import { useWakeLock } from '../lib/wake'
import { Icon, PLAY, Pick, STOP, Seg, Sheet, Stepper, Toggle, useFrame, useStore } from './kit'
import { Neck } from './Neck'

export const useTuning = () => { const { data } = useStore(); return [...TUNINGS, ...data.customTunings].find(t => t.id === data.tuningId) ?? TUNINGS[0] }
const SPEAKER = 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', ROWS = 7

export function Fretboard() {
  const { data, set, go } = useStore()
  const tuning = useTuning()
  const { root, shape } = data.fret
  const s = [...SCALES, ...ARPEGGIOS].find(x => x.id === shape)!, minor = isMinor(s.notes)
  const chords = keyChords(root, minor)
  const [pick, setPick] = useState(0)
  const [voice, setVoice] = useState<VoicingId>('root')
  const [label, setLabel] = useState<'notes' | 'degrees'>('notes')
  const [lit, setLit] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [step, setStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const chord = pick < 0 ? null : chords[pick]
  const spots = chord ? findShape(chord.root, chord.notes, voice, tuning.notes) : [], hand = fingers(spots)
  const low = Math.min(...spots.map(x => x[1]).filter(f => f > 0), 99)
  const best = low === 99 ? 0 : Math.max(0, Math.min(low - 1, 15 - ROWS))
  const [from, setFrom] = useState(best)
  useEffect(() => setFrom(best), [best, pick, voice, root, shape])
  const timers = useRef<number[]>([])
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current = []; setLit(null) }
  const run = useRef<ReturnType<typeof startSteps> | null>(null)
  const stop = useRef(() => { run.current?.stop(); run.current = null; setPlaying(false); setStep(-1) }).current
  useEffect(() => () => { quiet(); stop(); release(stop) }, [stop])
  useWakeLock(playing)

  const playScale = () => {
    quiet()
    const lowest = tuning.notes[0], first = lowest + (((root - lowest) % 12) + 12) % 12, up = [...s.notes, 12].map(n => first + n)
    ;[...up, ...up.slice(0, -1).reverse()].forEach((n, i, a) => timers.current.push(window.setTimeout(() => { pluck(n, 0.5); setLit(n) }, i * 360), ...(i === a.length - 1 ? [window.setTimeout(() => setLit(null), (i + 1) * 360)] : [])))
  }
  const strum = (v: VoicingId) => { if (!chord) return; const t = audio().currentTime + 0.03; findShape(chord.root, chord.notes, v, tuning.notes).forEach(([k, f], i) => bass(tuning.notes[k] + f + (tuning.notes[k] + f < 40 ? 12 : 0), t + i * 0.09, 1.6, mix(), 0.7)) }
  const live = useRef({ prog: data.prog, chords })
  live.current = { prog: data.prog, chords }
  const jam = () => {
    if (playing) return stop()
    takeOver(stop)
    const out = channel(), r = startSteps(() => data.backing.bpm, (bar, q, t0) => {
      const { prog, chords } = live.current
      if (!prog.length) return
      const c = chords[prog[bar % prog.length]], b = data.backing.bpm, t = t0 + (q * 15) / b
      if (q === 0 || q === 8) { keys(c.notes.map(n => 53 + ((c.root + n - 5 + 24) % 12)), t, (q ? 6 : 7) * 15 / b, out, 1.4); bass(bassRoot(c.root) + (q ? c.notes[2] : 0), t, 90 / b, out) }
      if (q % 4 === 0) drum(q % 8 ? 'snare' : 'kick', t, out)
      if (q % 2 === 0) drum('hat', t, out)
    })
    run.current = { ...r, stop: () => { r.stop(); out.gain.setTargetAtTime(0, audio().currentTime, 0.02); setTimeout(() => out.disconnect(), 200) } }
    setPlaying(true)
  }
  useFrame(playing, () => { const a = run.current?.at(); if (a && data.prog.length && a.bar % data.prog.length !== step) setStep(a.bar % data.prog.length) })
  useEffect(() => { if (!data.prog.length) stop() }, [data.prog.length, stop])
  const degree = (m: number) => (((m - root) % 12) + 12) % 12
  const text = (c: (typeof chords)[number]) => `${c.numeral} (${chordLabel(c, root, minor)})`

  return (
    <section className="page split">
      <div className="col">
      <div className="card head3 picks">
        <Pick label="Key" value={root} onChange={v => set(d => ({ fret: { ...d.fret, root: Number(v) } }))}>{NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</Pick>
        <Pick label="Type" value={shape} onChange={v => set(d => ({ fret: { ...d.fret, shape: v } }))}>
          <optgroup label="Scales">{SCALES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup><optgroup label="Arpeggios">{ARPEGGIOS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
        </Pick>
        <Pick label="Chord" value={pick} onChange={v => setPick(Number(v))}><option value={-1}>None</option>{chords.map((c, i) => <option key={i} value={i}>{chordLabel(c, root, minor)}</option>)}</Pick>
      </div>
      <Neck upright from={from} frets={ROWS} key={String(data.lefty)} notes={tuning.notes} lefty={data.lefty} onTap={m => { pluck(m); setLit(m) }}
        dot={(m, k, f) => {
          const i = spots.findIndex(x => x[0] === k && x[1] === f)
          if (i >= 0) return { text: hand[i] ? String(hand[i]) : 'O', root: (m - chord!.root) % 12 === 0, kind: 'finger' }
          const d = degree(m)
          return s.notes.includes(d) ? { text: label === 'notes' ? spellIn(m, root, s.notes) : DEGREES[d], root: !chord && d === 0, kind: chord ? 'ghost' : undefined, faint: lit !== null && lit !== m } : lit === m ? { text: spellIn(m, root, s.notes) } : null
        }} />
      <Stepper label="Neck position" value={from} min={0} max={15 - ROWS} unit={from ? '' : ''} onChange={setFrom} />
      {chord && <p className="hint">Circles with numbers are the chord: which finger to use, O for an open string. Orange is the root. Gray notes are the rest of the scale.</p>}
      </div>
      <div className="col">
      {chord && <div className="card new"><strong>Chord Voicings</strong><div className="sounds">{VOICINGS.map(v => <button key={v.id} role="radio" aria-checked={voice === v.id} onClick={() => { setVoice(v.id); strum(v.id) }}>{v.name}<Icon d={SPEAKER} /></button>)}</div></div>}
      <div className="card"><div className="between"><strong>Progression Builder</strong><button className="round" aria-label={playing ? 'Stop progression' : 'Play progression'} disabled={!data.prog.length} onClick={jam}><Icon d={playing ? STOP : PLAY} /></button></div>
        <div className="prog">{data.prog.map((c, i) => <button key={i} className={step === i ? 'now' : ''} aria-label={`${text(chords[c])}, tap to remove`} onClick={() => set(d => ({ prog: d.prog.filter((_, k) => k !== i) }))}>{text(chords[c])}</button>)}{data.prog.length < 16 && <button className="add" aria-label="Add a chord" onClick={() => setAdding(true)}>+</button>}</div>
        <small>Tap a chord to remove it.</small>
        <button disabled={!data.prog.length} onClick={() => { const names = data.prog.map(c => { const k = chords[c]; return spell(k.root, { root, minor }).replace('♭', 'b').replace('♯', '#') + k.suffix }); set(d => ({ backing: { ...d.backing, text: `| ${names.join(' | ')} |` } })); go('jam/backing') }}>Open in Backing</button></div>
      <h2>Scale</h2>
      <Seg label="Show" value={label} options={[{ id: 'notes', name: 'Note names' }, { id: 'degrees', name: 'Scale steps' }]} onChange={setLabel} />
      <button onClick={playScale}>Play the scale</button>
      <Toggle label="Left-handed neck" on={data.lefty} onChange={lefty => set({ lefty })} />
      <button className="quiet" onClick={() => go('tuner')}>Neck follows your tuning: {tuning.group}, {tuning.name}</button>
      </div>
      {adding && <Sheet menu title="Add a chord" onClose={() => setAdding(false)}>{chords.map((c, i) => <button key={i} className="rowmain" onClick={() => { set(d => ({ prog: [...d.prog, i] })); strumOne(c); setAdding(false) }}><strong>{c.numeral}</strong><span>{chordLabel(c, root, minor)}</span></button>)}</Sheet>}
    </section>
  )
}
const strumOne = (c: { root: number; notes: number[] }) => keys(c.notes.map(n => 53 + ((c.root + n - 5 + 24) % 12)), audio().currentTime + 0.03, 1.2, mix(), 1.6)
