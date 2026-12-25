import { useEffect, useRef, useState } from 'react'
import { IN_TUNE, TUNINGS, landed, midiToFreq, noteName, octave, readPitch, type Reading, type Tuning } from '../lib/music'
import { Smoother, detectPitch } from '../lib/pitch'
import { audioMode, micProblem, openMic, release, startTone, takeOver, type Mic } from '../lib/audio'
import { useWakeLock } from '../lib/wake'
import { newId } from '../lib/store'
import { same } from '../lib/merge'
import { Delete, Seg, Sheet, Slider, Stepper, Toggle, useFrame, useStore } from './kit'
import { Wave } from './Wave'

/** Dial shows 20 cents each way over 42 degrees; anything further rests at the end. */
const REACH = 20, SPAN = 2.1
const onDial = (c: number) => Math.max(-REACH, Math.min(REACH, c))

/** Piece of the fan between two readings in cents and two distances from its centre. */
function fan(from: number, to: number, r1: number, r2: number) {
  const at = (c: number, r: number) => { const a = (c * SPAN * Math.PI) / 180; return `${160 + r * Math.sin(a)} ${208 - r * Math.cos(a)}` }
  return `M${at(from, r1)} L${at(from, r2)} A${r2} ${r2} 0 0 1 ${at(to, r2)} L${at(to, r1)} A${r1} ${r1} 0 0 0 ${at(from, r1)} Z`
}

export function Tuner() {
  const { data, set } = useStore()
  const all = [...TUNINGS, ...data.customTunings]
  const tuning = all.find(t => t.id === data.tuningId) ?? all[0]
  const [mode, setMode] = useState<'mic' | 'tones'>('mic')
  const [locked, setLocked] = useState<number | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [mic, setMic] = useState<Mic | null>(null)
  const [opening, setOpening] = useState(false)
  const [tone, setTone] = useState<number | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [ref, setRef] = useState(false)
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
    micRef.current?.close(); micRef.current = null; setMic(null); setReading(null); setDone(null)
    stopTone.current?.(); stopTone.current = null; setTone(null)
  }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; quiet(); release(quiet) } }, [quiet])

  const listen = async () => {
    if (mic) { quiet(); return }
    setError(''); takeOver(quiet); setOpening(true)
    try {
      const m = await openMic()
      if (!alive.current) { m.close(); return }
      smooth.current.reset(); m.gain.gain.value = data.micGain; micRef.current = m; setMic(m)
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
    if (p) { last.current.heard = now; const r = readPitch(smooth.current.push(p.freq), data.a4, tuning.notes, locked); setReading(r); setDone(was => landed(was, r.stringIndex, r.cents)) }
    else if (now - last.current.heard > 1500 && reading) { smooth.current.reset(); setReading(null) }
  })

  const tapString = (i: number) => {
    if (mode === 'mic') { setLocked(locked === i ? null : i); smooth.current.reset(); setReading(null); return }
    const same = tone === i
    stopTone.current?.(); stopTone.current = null; setTone(null)
    if (!same) { takeOver(quiet); audioMode('playback'); stopTone.current = startTone(midiToFreq(tuning.notes[i], data.a4)); setTone(i) }
  }

  const cents = reading ? Math.round(reading.cents) : 0
  const hz = reading ? midiToFreq(reading.target + reading.cents / 100, data.a4) - midiToFreq(reading.target, data.a4) : 0
  const ok = !!reading && Math.abs(reading.cents) <= IN_TUNE
  const shown = reading ? reading.target : mode === 'tones' && tone !== null ? tuning.notes[tone] : locked !== null ? tuning.notes[locked] : null
  const status = reading
    ? ok ? 'In tune' : cents < 0 ? 'Too low, tighten' : 'Too high, loosen'
    : mode === 'tones' ? (tone !== null ? `Playing ${midiToFreq(tuning.notes[tone], data.a4).toFixed(1)} Hz` : 'Tap a string to hear it') : mic ? 'Play one string' : 'Ready to tune'
  const active = mode === 'tones' ? tone : reading ? reading.stringIndex : locked

  return (
    <section className="page tuner split">
      <div className="col">
      {mic && <Wave mic={mic} state={reading ? (ok ? 'ok' : 'on') : 'idle'} />}
      <div className={'readout new' + (ok ? ' ok' : '')} aria-live="off">
        <p className={'status' + (ok ? ' ok' : '')}><strong>{ok ? '0 / IN TUNE' : status}</strong></p>
        <svg className="fan" viewBox="0 0 320 172" role="img" aria-label={reading ? `${cents} cents` : 'No reading'}>
          <defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--good)" stopOpacity=".55" /><stop offset="1" stopColor="var(--good)" stopOpacity="0" /></linearGradient></defs>
          <path className="body" d={fan(-REACH, REACH, 78, 158)} /><path d={fan(-5, 5, 78, 158)} fill="url(#beam)" opacity={ok ? 1 : 0.35} />
          <path className="low" d={fan(-REACH, -7, 146, 158)} /><path className="mid" d={fan(-7, 7, 146, 158)} /><path className="high" d={fan(7, REACH, 146, 158)} />
          {Array.from({ length: 41 }, (_, i) => i - 20).map(c => <line key={c} className={c % 10 ? '' : 'long'} y1={-164} y2={c % 10 ? (c % 5 ? -169 : -172) : -176} transform={`translate(160 208) rotate(${c * SPAN})`} />)}
          {[-20, -10, 0, 10, 20].map(c => <text key={c} x={160 + 188 * Math.sin((c * SPAN * Math.PI) / 180)} y={212 - 188 * Math.cos((c * SPAN * Math.PI) / 180)}>{c}</text>)}
          <g className={ok ? 'hand ok' : 'hand'} style={{ transform: `translate(160px, 208px) rotate(${reading ? onDial(reading.cents) * SPAN : 0}deg)`, opacity: reading ? 1 : 0.25 }}><path d="M-5 -80 L-2 -157 H2 L5 -80 Z" /></g>
        </svg>
        <div className="notebox"><div className={shown === null ? 'note none' : 'note'}>{shown === null ? '–' : <>{noteName(shown)}<sub>{octave(shown)}</sub></>}</div>{reading && <b className="offset">{hz >= 0 ? '+' : ''}{hz.toFixed(1)} Hz<small>{cents > 0 ? '+' : ''}{cents} cents</small></b>}</div>
      </div>
      <div className="strings" style={{ gridTemplateColumns: `repeat(${tuning.notes.length}, 1fr)` }}>
        {tuning.notes.map((n, i) => (
          <button key={i} aria-pressed={active === i} className={(active === i && ok ? 'ok' : '') + (done === i ? ' landed' : '')} onClick={() => tapString(i)}><span>{noteName(n)}<sub>{octave(n)}</sub></span>
          </button>
        ))}
      </div>
      </div>
      <div className="col">
      {mode === 'mic' && <div className="block new">
        <Toggle label="Auto Mode" on={locked === null} onChange={v => { setLocked(v ? null : reading?.stringIndex ?? 0); smooth.current.reset(); setReading(null) }} />
        <p className="hint">{locked === null ? 'Finds the string. Tap one to lock it.' : `Listening only for the ${noteName(tuning.notes[locked])} string.`}</p>
        <Slider label="Mic Gain" unit="%" min={50} max={400} step={10} value={Math.round(data.micGain * 100)} onChange={v => { set({ micGain: v / 100 }); if (micRef.current) micRef.current.gain.gain.value = v / 100 }} />
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <Seg start label="Tuning method" value={mode} options={[{ id: 'mic', name: 'Microphone' }, { id: 'tones', name: 'Reference tones' }]} onChange={m => { quiet(); setMode(m) }} />
      <div className="settings new">
        <button onClick={() => setChoosing(true)}><small>Tuning</small><strong>{tuning.name}</strong><small>{tuning.group}</small></button>
        <button onClick={() => setRef(true)}><small>Reference</small><strong>{data.a4} Hz</strong><small>Concert pitch A</small></button>
      </div>
      </div>
      {mode === 'mic' && <div className="dock"><button className={mic ? 'big live' : 'big'} disabled={opening} onClick={listen}>{mic ? 'Stop listening' : opening ? 'Opening microphone…' : 'Start tuning'}</button></div>}

      {ref && <Sheet menu title="Reference" onClose={() => setRef(false)}><p>Most music uses 440 Hz. Change it only to match a recording or an instrument.</p><Stepper label="Concert pitch A" unit=" Hz" value={data.a4} min={415} max={466} onChange={a4 => set({ a4 })} />{data.a4 !== 440 && <button onClick={() => set({ a4: 440 })}>Back to 440 Hz</button>}</Sheet>}

      {choosing && (
        <Sheet menu title="Choose a tuning" onClose={() => setChoosing(false)}>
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
    <Sheet title={exists ? 'Edit tuning' : 'New tuning'} dirty={name !== tuning.name || !same(notes, tuning.notes)} onClose={onClose}>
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
