import { useEffect, useRef, useState } from 'react'
import { audio, audioMode, release, takeOver } from '../lib/audio'
import { output } from '../lib/fx'
import { FILE_RATE, analyse, chordName, chordNotes, keyName, spell, type Analysis } from '../lib/harmony'
import { findTempo, toBars } from '../lib/arrange'
import { pitchShift, wav } from '../lib/shift'
import { tracks, type Track } from '../lib/files'
import { DEFAULTS, newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { fetchSong, type Find } from '../lib/search'
import { Search } from './Search'
import { Video } from './Video'
import { Delete, Seg, Stepper, Toggle, clock, useFrame, useStore } from './kit'
import { ScaleNotes } from './Detector'

const EQ = [{ id: 'normal', name: 'Normal' }, { id: 'boost', name: 'Boost bass' }, { id: 'cut', name: 'Cut bass' }, { id: 'solo', name: 'Bass only' }] as const
type Eq = (typeof EQ)[number]['id']

async function decode(blob: Blob): Promise<AudioBuffer> { return audio().decodeAudioData(await blob.arrayBuffer()) }
async function mono(buf: AudioBuffer): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * FILE_RATE), FILE_RATE)
  const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start()
  return (await off.startRendering()).getChannelData(0)
}

export function PlayAlong() {
  const { data, set, say, go } = useStore()
  const [list, setList] = useState<Track[]>([])
  const [track, setTrack] = useState<Track | null>(null)
  const [src, setSrc] = useState('')
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [speed, setSpeed] = useState(100)
  const [shift, setShift] = useState(0)
  const [want, setWant] = useState(0)
  const [eq, setEq] = useState<Eq>('normal')
  const [a, setA] = useState<number | null>(null)
  const [z, setZ] = useState<number | null>(null)
  const [loop, setLoop] = useState(true)
  const [busy, setBusy] = useState<{ what: string; p: number } | null>(null)
  const [found, setFound] = useState<Analysis | null>(null)
  const [tempo, setTempo] = useState(100)
  const [error, setError] = useState('')
  const el = useRef<HTMLAudioElement>(null)
  const nodes = useRef<{ shelf: BiquadFilterNode; low: BiquadFilterNode; gain: GainNode } | null>(null)
  const job = useRef(0)
  const [find, setFind] = useState<Find | null>(null)
  const [getting, setGetting] = useState<number | null>(null)
  const [lost, setLost] = useState('')
  const net = useRef<AbortController | null>(null)
  const rowRef = useRef<HTMLButtonElement>(null)
  useWakeLock(playing)

  const stop = useRef(() => el.current?.pause()).current
  useEffect(() => { tracks.all().then(setList).catch(() => {}); return () => { job.current++; net.current?.abort(); stop(); release(stop) } }, [stop])
  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  useEffect(() => { if (el.current) { el.current.preservesPitch = true; el.current.playbackRate = speed / 100 } }, [speed, src])
  useEffect(() => {
    const n = nodes.current
    if (!n) return
    n.shelf.gain.value = eq === 'boost' ? 9 : eq === 'cut' ? -30 : 0
    n.low.frequency.value = eq === 'solo' ? 260 : 20000
    n.gain.gain.value = eq === 'solo' ? 1.8 : eq === 'boost' ? 0.6 : 1
  }, [eq, playing])

  const load = (t: Track, from: Find | null = null) => {
    net.current?.abort(); setGetting(null); setLost(''); setFind(from); job.current++; setBusy(null); setError(''); setTrack(t); setSrc(URL.createObjectURL(t.blob)); setTime(0); setA(null); setZ(null); setShift(0); setWant(0); setFound(null)
  }
  const keep = (f: Find) => set(d => ({ finds: [f, ...d.finds.filter(x => x.id !== f.id)].slice(0, 20) }))
  const openFind = async (f: Find) => {
    net.current?.abort(); el.current?.pause(); job.current++; setBusy(null); setTrack(null); setSrc(''); setFind(f); setLost(''); setGetting(null)
    if (f.from === 'youtube') return
    const c = (net.current = new AbortController())
    setGetting(0)
    try {
      const blob = await fetchSong(f, p => { if (net.current === c) setGetting(p) }, c.signal)
      if (net.current !== c || c.signal.aborted) return
      keep(f); load({ id: f.id, name: f.title, date: Date.now(), blob }, f)
    } catch { if (net.current === c && !c.signal.aborted) { setGetting(null); setLost('This song couldn’t be loaded. Check your internet connection, or try another version.') } }
  }
  const close = () => { net.current?.abort(); el.current?.pause(); job.current++; setBusy(null); setTrack(null); setSrc(''); setFind(null); setGetting(null); setLost('') }
  const add = async (file: File | undefined) => {
    if (!file) return
    const t: Track = { id: newId(), name: file.name.replace(/\.[^.]+$/, ''), date: Date.now(), blob: file }
    load(t)
    try { await tracks.put(t); setList(await tracks.all()) } catch { say('Not enough space to keep this song on the device. You can still use it now.') }
  }
  const toggle = () => {
    const p = el.current!
    if (!p.paused) return p.pause()
    takeOver(stop); audioMode('playback')
    const c = audio()
    if (!nodes.current) {
      const s = c.createMediaElementSource(p), shelf = c.createBiquadFilter(), low = c.createBiquadFilter(), gain = c.createGain()
      shelf.type = 'lowshelf'; shelf.frequency.value = 180; low.type = 'lowpass'; low.frequency.value = 20000
      s.connect(shelf).connect(low).connect(gain).connect(output())
      nodes.current = { shelf, low, gain }
    }
    if (loop && a !== null && z !== null && (p.currentTime < a || p.currentTime >= z)) p.currentTime = a
    p.play().catch(() => setError('This file can’t be played here. Try an MP3, M4A or WAV file.'))
  }
  useFrame(playing, () => {
    const p = el.current!
    if (loop && a !== null && z !== null && p.currentTime >= z) p.currentTime = a
    if (Math.abs(p.currentTime - time) > 0.05) setTime(p.currentTime)
  })
  const seek = (t: number) => { el.current!.currentTime = t; setTime(t) }

  const work = async (what: string, f: (buf: AudioBuffer, step: (p: number) => void, off: () => boolean) => Promise<void>) => {
    const id = ++job.current, off = () => job.current !== id
    setBusy({ what, p: 0 }); setError('')
    try { const buf = await decode(track!.blob); if (!off()) await f(buf, p => { if (!off()) setBusy({ what, p }) }, off) }
    catch { if (!off()) setError('This file can’t be read. Try an MP3, M4A or WAV file.') }
    if (!off()) setBusy(null)
  }
  const detect = () => work('Finding the key and chords', async (buf, step, off) => { const x = await mono(buf), r = await analyse(x, FILE_RATE, step, off); if (r) { setTempo(findTempo(x, FILE_RATE)); setFound(r) } })
  const applyKey = () => {
    const t = el.current!.currentTime
    const swap = (blob: Blob) => { const was = !el.current!.paused; el.current!.pause(); setSrc(URL.createObjectURL(blob)); setShift(want); const p = el.current!; p.addEventListener('loadedmetadata', () => { p.currentTime = t; if (was) void p.play() }, { once: true }) }
    if (want === 0) return swap(track!.blob)
    void work('Changing the key', async (buf, step, off) => {
      const ch = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i))
      const out = await pitchShift(ch, buf.sampleRate, want, step, off)
      if (out && !off()) swap(wav(out, buf.sampleRate))
    })
  }

  // Detected on the original file, so names move with the key you chose.
  const moved = (c: number) => (c < 0 ? c : (((Math.floor(c / 8) + shift + 12) % 12) * 8 + (c % 8)))
  const key = found?.key ? { ...found.key, root: (found.key.root + shift + 12) % 12 } : null
  const idx = found ? found.segments.findIndex(s => time >= s.start && time < s.end) : -1
  const seg = idx >= 0 ? found!.segments[idx] : null
  useEffect(() => { const r = rowRef.current; if (playing && r) { const box = r.parentElement!; box.scrollTo({ top: r.offsetTop - box.clientHeight / 2, behavior: 'smooth' }) } }, [idx, playing])
  const looped = a !== null && z !== null
  const toBacking = () => {
    const part = looped ? found!.segments.filter(s => s.end > a + 0.1 && s.start < z - 0.1).map(s => ({ ...s, start: Math.max(a, s.start), end: Math.min(z, s.end) })) : found!.segments
    const text = toBars(part, tempo, c => chordName(moved(c), key).replace('♭', 'b').replace('♯', '#'))
    if (!text) return say('There are no chords in this part')
    const setup = { ...data.backing, text, bpm: Math.min(240, Math.max(40, Math.round((tempo * speed) / 100))), bass: false, drums: true, keys: true }
    set(d => {
      // Keep what was in Backing if it was never saved.
      const known = d.backings.some(b => b.setup.text === d.backing.text) || d.backing.text === DEFAULTS.backing.text
      const kept = known ? d.backings : [...d.backings.filter(b => b.id !== 'before'), { id: 'before', name: 'Before your last song', setup: d.backing }]
      return { backing: setup, backings: [...kept, { id: newId(), name: track!.name.slice(0, 60) + (looped ? ' (loop)' : ''), setup }] }
    })
    say('Loaded and saved in Backing'); go('jam/backing')
  }
  const toSongbook = () => {
    const names = found!.segments.filter(s => s.chord >= 0 && s.end - s.start > 0.6).map(s => `${clock(s.start)}  ${chordName(moved(s.chord), key).replace('♭', 'b').replace('♯', '#')}`)
    set(d => ({ songs: [...d.songs, { id: newId(), title: track!.name.slice(0, 80), artist: '', bpm: 0, shift: 0, key: '', body: `${key ? `Key: ${keyName(key).replace('♭', 'b').replace('♯', '#')}\n\n` : ''}${names.join('\n')}` }] }))
    say('Added to your songbook')
  }

  return (
    <section className="page">
      <Search open={find} onOpen={f => void openFind(f)} />
      {find?.from === 'youtube' && <Video key={find.id} find={find} onTitle={(title, artist) => { const f = { ...find, title: title.slice(0, 80), artist: artist.slice(0, 80) }; setFind(f); keep(f) }} />}
      {find && getting !== null && <><h2 className="songname">{find.title}</h2><div className="busy" role="status"><span>Loading the song… {Math.round(getting * 100)}%</span><progress value={getting} /><button className="quiet" onClick={close}>Cancel</button></div></>}
      {lost && <><p className="error" role="alert">{lost}</p><button onClick={() => void openFind(find!)}>Try again</button></>}
      {(find || track) && getting === null && <button className="quiet" onClick={close}>Close this song</button>}
      {!find && <label className="filepick new"><input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac" onChange={e => { void add(e.target.files?.[0]); e.target.value = '' }} /><strong>{track ? 'Open another song' : 'Open a song from your device'}</strong><span>MP3, M4A or WAV. It stays on this device.</span></label>}
      {!track && !find && list.length === 0 && <p className="hint">Search or open a song to slow it down, loop the hard part, change its key, bring out the bass and find its chords.</p>}
      <audio ref={el} src={src || undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onLoadedMetadata={e => { const p = e.currentTarget; p.preservesPitch = true; p.playbackRate = speed / 100; setLength(Number.isFinite(p.duration) ? p.duration : 0) }} onError={() => src && setError('This file can’t be played here. Try an MP3, M4A or WAV file.')} />
      {track && <>
        <h2 className="songname">{track.name}</h2>
        {find && <p className="hint">By {find.artist || 'an artist'} on <a href={find.page} target="_blank" rel="noopener">Audius</a>. Needs internet each time you open it.</p>}
        {found && <div className="nowchord"><strong>{seg ? (seg.chord < 0 ? '–' : chordName(moved(seg.chord), key)) : '–'}</strong><span>{seg && seg.chord >= 0 ? `Notes: ${chordNotes(moved(seg.chord)).map(n => spell(n, key)).join(', ')}. ` : ''}{found.segments[idx + 1] && idx >= 0 ? `Next: ${chordName(moved(found.segments[idx + 1].chord), key)}` : ''}</span></div>}
        <div className="track">
          {a !== null && length > 0 && <i style={{ left: `${(a / length) * 100}%`, width: `${(((z ?? length) - a) / length) * 100}%` }} />}
          <input type="range" aria-label="Position in song" min={0} max={length || 1} step={0.01} value={Math.min(time, length || 1)} onChange={e => seek(Number(e.target.value))} />
          <div><span>{clock(time)}</span><span>{clock(length)}</span></div>
        </div>
        <div className="transport dock"><button aria-label="Back 5 seconds" onClick={() => seek(Math.max(0, time - 5))}>−5 s</button><button className={playing ? 'big live' : 'big'} onClick={toggle}>{playing ? 'Pause' : 'Play'}</button><button aria-label="Forward 5 seconds" onClick={() => seek(Math.min(length, time + 5))}>+5 s</button></div>
        {error && <p className="error" role="alert">{error}</p>}
        <h2>Loop a section</h2>
        <div className="btns three"><button aria-pressed={a !== null} onClick={() => { setA(time); if (z !== null && z <= time) setZ(null) }}>Start{a !== null ? ` ${clock(a)}` : ' here'}</button><button aria-pressed={z !== null} disabled={a === null || time <= a + 0.3} onClick={() => { setZ(time); setLoop(true) }}>End{z !== null ? ` ${clock(z)}` : ' here'}</button><button disabled={a === null} onClick={() => { setA(null); setZ(null) }}>Clear</button></div>
        {a !== null && z !== null && <Toggle label="Repeat the loop" on={loop} onChange={setLoop} />}
        <h2>Speed</h2>
        <Stepper label="Playback speed" unit="%" value={speed} min={40} max={150} step={5} onChange={setSpeed} />
        <h2>Bass level</h2>
        <Seg label="Bass level" value={eq} options={[...EQ]} onChange={setEq} />
        <h2>Key change</h2>
        <Stepper label="Half steps" value={want} min={-6} max={6} onChange={setWant} />
        {want !== shift && <button className="alt big" disabled={!!busy} onClick={applyKey}>{want === 0 ? 'Go back to the original key' : `Change key by ${want > 0 ? '+' : ''}${want}`}</button>}
        <h2>Key and chords</h2>
        {!found && <button className="big" disabled={!!busy} onClick={detect}>Find the key and chords</button>}
        {busy && <div className="busy" role="status"><span>{busy.what}… {Math.round(busy.p * 100)}%</span><progress value={busy.p} /><button className="quiet" onClick={() => { job.current++; setBusy(null) }}>Cancel</button></div>}
        {found && !key && <p className="hint">No clear chords found in this recording.</p>}
        {found && key && <>
          <div className="found key"><span>Key</span><strong>{keyName(key)}</strong><ScaleNotes k={key} />
            <p>{found.sure ? 'Clear result.' : `Close call. It could also be ${found.others.map(k => keyName({ ...k, root: (k.root + shift + 12) % 12 })).join(' or ')}.`}{Math.abs(found.cents) > 12 ? ` The recording is ${Math.abs(found.cents)} cents ${found.cents < 0 ? 'below' : 'above'} standard tuning.` : ''}</p></div>
          <p className="hint">Tap a chord to jump to it.</p>
          <div className="timeline">{found.segments.map((s, i) => <button key={i} ref={i === idx ? rowRef : undefined} aria-current={i === idx} onClick={() => seek(s.start + 0.01)}><span>{clock(s.start)}</span><strong>{s.chord < 0 ? '–' : chordName(moved(s.chord), key)}</strong></button>)}</div>
          <button className="big new" onClick={toBacking}>{looped ? 'Jam over the loop’s chords' : 'Jam over these chords'}</button>
          <p className="hint">Makes a backing track at about {Math.round((tempo * speed) / 100)} bpm. Set a loop first to use only that part.</p>
          <button className="quiet" onClick={toSongbook}>Copy these chords to the songbook</button>
        </>}
      </>}
      {list.length > 0 && <><h2>Your practice songs</h2>{list.map(t => <div className="row" key={t.id}><button className="rowmain" aria-pressed={t.id === track?.id} onClick={() => load(t)}><strong>{t.name}</strong><span>{(t.blob.size / 1e6).toFixed(1)} MB</span></button><Delete what={t.name} onDelete={async () => { await tracks.remove(t.id); setList(await tracks.all()) }} /></div>)}</>}
    </section>
  )
}
