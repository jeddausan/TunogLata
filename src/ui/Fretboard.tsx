import { useEffect, useRef, useState } from 'react'
import { TUNINGS } from '../lib/music'
import { NOTE_NAMES } from '../lib/music'
import { spellIn } from '../lib/harmony'
import { ARPEGGIOS, DEGREES, SCALES } from '../lib/theory'
import { pluck } from '../lib/synth'
import { Pick, Seg, Toggle, useStore } from './kit'
import { Neck } from './Neck'

export const useTuning = () => { const { data } = useStore(); return [...TUNINGS, ...data.customTunings].find(t => t.id === data.tuningId) ?? TUNINGS[0] }

export function Fretboard() {
  const { data, set, go } = useStore()
  const tuning = useTuning()
  const [root, setRoot] = useState(4)
  const [shape, setShape] = useState('minpent')
  const [label, setLabel] = useState<'notes' | 'degrees'>('notes')
  const [lit, setLit] = useState<number | null>(null)
  const timers = useRef<number[]>([])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setLit(null) }
  useEffect(() => stop, [])
  const s = [...SCALES, ...ARPEGGIOS].find(x => x.id === shape)!
  const degree = (midi: number) => (((midi - root) % 12) + 12) % 12

  const play = () => {
    stop()
    const low = tuning.notes[0], first = low + ((root - low) % 12 + 12) % 12
    const up = [...s.notes, 12].map(n => first + n)
    ;[...up, ...up.slice(0, -1).reverse()].forEach((n, i, a) => timers.current.push(window.setTimeout(() => { pluck(n, 0.5); setLit(n) }, i * 360), ...(i === a.length - 1 ? [window.setTimeout(() => setLit(null), (i + 1) * 360)] : [])))
  }
  return (
    <section className="page">
      <div className="two">
        <Pick label="Root" value={root} onChange={v => { stop(); setRoot(Number(v)) }}>{NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</Pick>
        <Pick label="Scale or arpeggio" value={shape} onChange={v => { stop(); setShape(v) }}>
          <optgroup label="Scales">{SCALES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
          <optgroup label="Arpeggios">{ARPEGGIOS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
        </Pick>
      </div>
      <div className="notes new">{s.notes.map(n => <span key={n} className={n ? '' : 'root'}>{spellIn(root + n, root, s.notes)}<small>{DEGREES[n]}</small></span>)}</div>
      <Neck key={String(data.lefty)} notes={tuning.notes} lefty={data.lefty} onTap={m => { pluck(m); setLit(m) }}
        dot={m => { const d = degree(m); return s.notes.includes(d) ? { text: label === 'notes' ? spellIn(m, root, s.notes) : DEGREES[d], root: d === 0, faint: lit !== null && lit !== m } : lit === m ? { text: spellIn(m, root, s.notes) } : null }} />
      <Seg label="Show" value={label} options={[{ id: 'notes', name: 'Note names' }, { id: 'degrees', name: 'Scale steps' }]} onChange={setLabel} />
      <div className="dock"><button className="big" onClick={play}>Play it</button></div>
      <Toggle start label="Left-handed neck" on={data.lefty} onChange={lefty => set({ lefty })} />
      <button className="quiet" onClick={() => go('tuner')}>Neck follows your tuning: {tuning.group}, {tuning.name}</button>
    </section>
  )
}
