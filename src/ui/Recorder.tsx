import { useEffect, useRef, useState } from 'react'
import { micProblem, openMic, type Mic } from '../lib/audio'
import { saveFile, takes, type Take } from '../lib/files'
import { newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { Delete, clock, useFrame, useStore } from './kit'

export function Recorder() {
  const { say } = useStore()
  const [list, setList] = useState<Take[]>([])
  const [on, setOn] = useState(false)
  const [secs, setSecs] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')
  const [url, setUrl] = useState<{ id: string; src: string } | null>(null)
  const rec = useRef<{ r: MediaRecorder; mic: Mic; start: number } | null>(null)
  const buf = useRef(new Float32Array(2048))
  const alive = useRef(true)
  useWakeLock(on)
  const refresh = () => takes.all().then(l => alive.current && setList(l)).catch(() => setError('Saved recordings can’t be opened in this browser mode.'))
  useEffect(() => { alive.current = true; void refresh(); return () => { alive.current = false; if (rec.current?.r.state === 'recording') rec.current.r.stop() } }, [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url.src) }, [url])

  const toggle = async () => {
    if (rec.current) { rec.current.r.stop(); return }
    setError(''); setUrl(null)
    try {
      const mic = await openMic()
      if (!alive.current) return mic.close()
      const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(mic.stream, { mimeType: type, audioBitsPerSecond: 160000 })
      const parts: Blob[] = [], start = performance.now()
      r.ondataavailable = e => parts.push(e.data)
      r.onstop = async () => {
        mic.close(); rec.current = null
        const d = new Date()
        const t: Take = { id: newId(), name: `Take, ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`, date: d.getTime(), secs: (performance.now() - start) / 1000, blob: new Blob(parts, { type: r.mimeType.split(';')[0] }) }
        if (alive.current) { setOn(false); setLevel(0) }
        try { await takes.put(t) } catch { if (alive.current) setError('No space left on the device to save this take.') }
        void refresh()
      }
      r.start(1000)
      rec.current = { r, mic, start }; setSecs(0); setOn(true)
    } catch (e) { setError(micProblem(e)) }
  }
  useFrame(on, () => {
    const c = rec.current
    if (!c) return
    c.mic.analyser.getFloatTimeDomainData(buf.current)
    let m = 0
    for (const v of buf.current) m = Math.max(m, Math.abs(v))
    setLevel(l => Math.max(m, l * 0.9)); setSecs((performance.now() - c.start) / 1000)
  })
  const rename = async (t: Take, name: string) => { if (name.trim() && name !== t.name) { await takes.put({ ...t, name: name.trim().slice(0, 60) }); void refresh() } }
  const share = async (t: Take) => { if (!(await saveFile(`${t.name.replace(/[^\p{L}\d _-]+/gu, '')}.${t.blob.type.includes('mp4') ? 'm4a' : 'webm'}`, t.blob))) say('The file was not saved.') }

  return (
    <section className="page">
      <div className={'recbox' + (on ? ' on' : '')}><strong>{clock(secs)}</strong><div className="level"><i style={{ width: `${Math.min(100, level * 100)}%` }} className={level > 0.97 ? 'hot' : ''} /></div><span>{on ? (level > 0.97 ? 'Too loud. Move the phone back.' : 'Recording') : 'Ready'}</span></div>
      <div className="dock"><button className={on ? 'big live' : 'big'} onClick={toggle}>{on ? 'Stop and save' : 'Record'}</button></div>
      <p className="hint">Start the metronome first if you want a click while you record. Use headphones to keep it off the recording.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <h2>Your recordings</h2>
      {list.length === 0 && <p className="hint">Nothing here yet. Recordings stay on this device.</p>}
      {list.map(t => <div className="take" key={t.id}>
        <input aria-label="Recording name" defaultValue={t.name} maxLength={60} onBlur={e => void rename(t, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        {url?.id === t.id && <audio src={url.src} controls autoPlay />}
        <div className="btns"><button disabled={on} onClick={() => setUrl(url?.id === t.id ? null : { id: t.id, src: URL.createObjectURL(t.blob) })}>{url?.id === t.id ? 'Close player' : `Play ${clock(t.secs)}`}</button><button onClick={() => void share(t)}>Save file</button><Delete what={t.name} onDelete={async () => { await takes.remove(t.id); if (url?.id === t.id) setUrl(null); void refresh() }} /></div>
      </div>)}
    </section>
  )
}
