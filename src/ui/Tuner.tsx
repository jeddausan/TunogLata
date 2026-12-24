import { useEffect, useRef, useState } from 'react'
import { TUNINGS, midiToFreq, noteName, octave, readPitch, type Reading, type Tuning } from '../lib/music'
import { Smoother, detectPitch } from '../lib/pitch'
import { audioMode, micProblem, openMic, release, startTone, takeOver, type Mic } from '../lib/audio'
import { useWakeLock } from '../lib/wake'
import { newId } from '../lib/store'
import { Delete, Seg, Sheet, useFrame, useStore } from './kit'

/** Arc on the dial between two readings in cents. */
function arc(from: number, to: number) {
  const at = (c: number) => { const a = (c * 1.6 * Math.PI) / 180; return `${160 + 140 * Math.sin(a)} ${164 - 140 * Math.cos(a)}` }
  return `M${at(from)} A140 140 0 0 1 ${at(to)}`
}

export function Tuner() {
  const { data, set } = useStore()
  const all = [...TUNINGS, ...data.customTunings]
  const tuning = all.find(t => t.id === data.tuningId) ?? all[0]
  const [mode, setMode] = useState<'mic' | 'tones'>('mic')
  const [locked, setLocked] = useState<number | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [error, setError] = useState('')
  const [mic, setMic] = useState<Mic | null>(null)
  const [opening, setOpening] = useState(false)
  const [tone, setTone] = useState<number | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [editing, setEditing] = useState<Tuning | null>(null)
  const micRef = useRef<Mic | null>(null)
  const stopTone = useRef<(() => void) | null>(null)
  const smooth = useRef(new Smoother())
  const buf = useRef(new Float32Array(8192))
  const big = useRef(new Float32Array(16384))
  const last = useRef({ run: 0, heard: 0 })
  const alive = useRef(true)
  useWakeLock(!!mic || tone !== null)

  const quiet = useRef(() => {
    micRef.current?.close(); micRef.current = null; setMic(null); setReading(null)
    stopTone.current?.(); stopTone.current = null; setTone(null)
  }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; quiet(); release(quiet) } }, [quiet])

  const listen = async () => {
    if (mic) { quiet(); return }
    setError(''); takeOver(quiet); setOpening(true)
    try {
      const m = await openMic()
      if (!alive.current) { m.close(); return }
      smooth.current.reset(); micRef.current = m; setMic(m)
    } catch (e) { setError(micProblem(e)) }
    setOpening(false)
  }

  useFrame(!!mic, () => {
    const now = performance.now()
    if (now - last.current.run < 50) return
    last.current.run = now
    mic!.analyser.getFloatTimeDomainData(big.current)
    // The newest 8192 samples are enough for a low B and keep the needle quick.
    buf.current.set(big.current.subarray(big.current.length - 8192))
    const p = detectPitch(buf.current, mic!.rate)
    if (p) { last.current.heard = now; setReading(readPitch(smooth.current.push(p.freq), data.a4, tuning.notes, locked)) }
    else if (now - last.current.heard > 1500 && reading) { smooth.current.reset(); setReading(null) }
  })

  const tapString = (i: number) => {
    if (mode === 'mic') { setLocked(locked === i ? null : i); smooth.current.reset(); setReading(null); return }
    const same = tone === i
    stopTone.current?.(); stopTone.current = null; setTone(null)
    if (!same) { takeOver(quiet); audioMode('playback'); stopTone.current = startTone(midiToFreq(tuning.notes[i], data.a4)); setTone(i) }
  }

  const cents = reading ? Math.round(reading.cents) : 0
  const ok = !!reading && Math.abs(reading.cents) <= 4
  const shown = reading ? reading.target : mode === 'tones' && tone !== null ? tuning.notes[tone] : locked !== null ? tuning.notes[locked] : null
  const status = reading
    ? ok ? 'In tune' : cents < 0 ? 'Too low, tighten' : 'Too high, loosen'
    : mode === 'tones' ? (tone !== null ? `Playing ${midiToFreq(tuning.notes[tone], data.a4).toFixed(1)} Hz` : 'Tap a string to hear it') : mic ? 'Play one string' : 'Turn on the microphone to tune'
  const active = mode === 'tones' ? tone : reading ? reading.stringIndex : locked

  return (
    <section className="page tuner">
      <button className="wide-pick" onClick={() => setChoosing(true)}><span>{tuning.group}</span><strong>{tuning.name}</strong><em>Change</em></button>
      <div className={'readout new' + (ok ? ' ok' : '')} aria-live="off">
        <div className="dial">
          <svg viewBox="0 0 320 196" role="img" aria-label={reading ? `${cents} cents` : 'No reading'}>
            <path className="arc" d={arc(-50, 50)} /><path className="zone" d={arc(-4, 4)} />
            {Array.from({ length: 21 }, (_, i) => (i - 10) * 5).map(c => <line key={c} className={c % 25 ? '' : 'long'} y1={-116} y2={c % 25 ? -108 : -100} transform={`translate(160 164) rotate(${c * 1.6})`} />)}
            {reading && <g className="needle" style={{ transform: `translate(160px, 164px) rotate(${Math.max(-50, Math.min(50, reading.cents)) * 1.6}deg)` }}><circle cy={-140} r={ok ? 15 : 12} /></g>}
          </svg>
          <div className="note">{shown === null ? '–' : <>{noteName(shown)}<sub>{octave(shown)}</sub></>}</div>
        </div>
        <p className="status"><strong>{status}</strong>{reading && !ok && <span>{cents > 0 ? '+' : ''}{cents} cents</span>}</p>
      </div>
      <div className="strings" style={{ gridTemplateColumns: `repeat(${tuning.notes.length}, 1fr)` }}>
        {tuning.notes.map((n, i) => (
          <button key={i} aria-pressed={active === i} className={active === i && ok ? 'ok' : ''} onClick={() => tapString(i)} style={{ '--w': `${Math.max(1.5, 7.5 - (n - 23) * 0.16)}px` } as React.CSSProperties}>
            <i /><span>{noteName(n)}<sub>{octave(n)}</sub></span>
          </button>
        ))}
      </div>
      {mode === 'mic' && <p className="hint">{locked === null ? 'Finds the string for you. Tap a string to lock onto it.' : 'Locked to one string. Tap it again to unlock.'}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <Seg start label="Tuning method" value={mode} options={[{ id: 'mic', name: 'Microphone' }, { id: 'tones', name: 'Reference tones' }]} onChange={m => { quiet(); setMode(m) }} />
      {mode === 'mic' && <div className="dock"><button className={mic ? 'big live' : 'big'} disabled={opening} onClick={listen}>{mic ? 'Stop listening' : opening ? 'Opening microphone…' : 'Start tuning'}</button></div>}

      {choosing && (
        <Sheet title="Choose a tuning" onClose={() => setChoosing(false)}>
          {[...new Set(all.map(t => t.group))].map(group => (
            <div key={group} className="group"><h3>{group}</h3>
              {all.filter(t => t.group === group).map(t => (
                <div key={t.id} className="row">
                  <button className="rowmain" aria-pressed={t.id === tuning.id} onClick={() => { set({ tuningId: t.id }); setLocked(null); setReading(null); setChoosing(false); stopTone.current?.(); stopTone.current = null; setTone(null) }}>
                    <strong>{t.name}</strong><span>{t.notes.map(noteName).join(' ')}</span>
                  </button>
                  {t.custom && <button className="quiet" onClick={() => { setChoosing(false); setEditing(t) }}>Edit</button>}
                </div>
              ))}
            </div>
          ))}
          <button className="big" onClick={() => { setChoosing(false); setEditing({ id: newId(), name: '', group: 'My tunings', notes: [...tuning.notes], custom: true }) }}>Make my own tuning</button>
        </Sheet>
      )}
      {editing && <Editor tuning={editing} exists={data.customTunings.some(t => t.id === editing.id)} onClose={() => setEditing(null)}
        onSave={t => { set(d => ({ tuningId: t.id, customTunings: d.customTunings.some(x => x.id === t.id) ? d.customTunings.map(x => (x.id === t.id ? t : x)) : [...d.customTunings, t] })); setLocked(null); setEditing(null) }}
        onDelete={() => { set(d => ({ customTunings: d.customTunings.filter(x => x.id !== editing.id), tuningId: d.tuningId === editing.id ? 'bass4' : d.tuningId })); setLocked(null); setEditing(null) }} />}
    </section>
  )
}

function Editor({ tuning, exists, onSave, onDelete, onClose }: { tuning: Tuning; exists: boolean; onSave: (t: Tuning) => void; onDelete: () => void; onClose: () => void }) {
  const [name, setName] = useState(tuning.name)
  const [notes, setNotes] = useState(tuning.notes)
  const move = (i: number, by: number) => setNotes(notes.map((n, k) => (k === i ? Math.min(83, Math.max(19, n + by)) : n)))
  return (
    <Sheet title={exists ? 'Edit tuning' : 'New tuning'} onClose={onClose}>
      <label className="field"><span>Name</span><input value={name} maxLength={40} placeholder="Drop C" onChange={e => setName(e.target.value)} /></label>
      <p className="hint">Lowest string first.</p>
      {notes.map((n, i) => (
        <div className="stepper" key={i}><span>String {notes.length - i}</span>
          <button aria-label={`String ${notes.length - i} down`} onClick={() => move(i, -1)}>−</button><output>{noteName(n)}{octave(n)}</output>
          <button aria-label={`String ${notes.length - i} up`} onClick={() => move(i, 1)}>+</button></div>
      ))}
      <div className="btns">
        <button disabled={notes.length >= 8} onClick={() => setNotes([...notes, Math.min(83, notes[notes.length - 1] + 5)])}>Add string</button>
        <button disabled={notes.length <= 1} onClick={() => setNotes(notes.slice(0, -1))}>Remove string</button>
        {exists && <Delete what={tuning.name} onDelete={onDelete} />}
      </div>
      <button className="big" disabled={!name.trim()} onClick={() => onSave({ ...tuning, name: name.trim(), notes })}>Save tuning</button>
    </Sheet>
  )
}
