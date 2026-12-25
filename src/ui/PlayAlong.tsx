import { useEffect, useRef, useState } from 'react'
import { audio, audioMode, release, takeOver } from '../lib/audio'
import { output } from '../lib/fx'
import { FILE_RATE, analyse, chordName, chordNotes, keyName, spell, type Analysis } from '../lib/harmony'
import { findTempo, toBars } from '../lib/arrange'
import { doubleTime, findBeats, gridBpm, halfTime, mixClick, shiftBar, type Grid } from '../lib/beats'
import { pitchShift, wav } from '../lib/shift'
import { tracks, type Track } from '../lib/files'
import { DEFAULTS, newId } from '../lib/store'
import { useWakeLock } from '../lib/wake'
import { chordResults, fetchSong, type Find } from '../lib/search'
import { useDrill } from './Drill'
import { Search } from './Search'
import { Video } from './Video'
import { Delete, NowChord, Seg, Stepper, Toggle, clock, useFrame, useStore } from './kit'
import { ScaleNotes } from './Detector'

const SPEEDS = Array.from({ length: 23 }, (_, i) => 40 + i * 5)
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
  const [grid, setGrid] = useState<Grid | null>(null)
  const [click, setClick] = useState(false)
  const [busy, setBusy] = useState<{ what: string; p: number } | null>(null)
  const [found, setFound] = useState<Analysis | null>(null)
  const [tempo, setTempo] = useState(100)
  const [error, setError] = useState('')
  const el = useRef<HTMLAudioElement>(null)
  const nodes = useRef<{ shelf: BiquadFilterNode; low: BiquadFilterNode; gain: GainNode } | null>(null)
  const job = useRef(0)
  /** The song in the chosen key, so the click can change without shifting it again. */
  const keyed = useRef<{ semi: number; blob: Blob } | null>(null)
  const [find, setFind] = useState<Find | null>(null)
  const [getting, setGetting] = useState<number | null>(null)
  const [lost, setLost] = useState('')
  const net = useRef<AbortController | null>(null)
  const rowRef = useRef<HTMLButtonElement>(null)
  useWakeLock(playing)

  const stopAll = useRef(() => {})
  const stop = useRef(() => stopAll.current()).current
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
    net.current?.abort(); setGetting(null); setLost(''); setFind(from); job.current++; setBusy(null); setError(''); setTrack(t); setSrc(URL.createObjectURL(t.blob)); setTime(0); setGrid(null); setClick(false); keyed.current = null; setShift(0); setWant(0); setFound(null)
    void detect(t.blob) // the chords show without being asked for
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
  const wire = () => {
    takeOver(stop); audioMode('playback')
    const c = audio()
    if (!nodes.current) {
      const s = c.createMediaElementSource(el.current!), shelf = c.createBiquadFilter(), low = c.createBiquadFilter(), gain = c.createGain()
      shelf.type = 'lowshelf'; shelf.frequency.value = 180; low.type = 'lowpass'; low.frequency.value = 20000
      s.connect(shelf).connect(low).connect(gain).connect(output())
      nodes.current = { shelf, low, gain }
    }
  }
  const start = () => { wire(); el.current?.play().catch(e => { if (e?.name !== 'AbortError') setError('This file can’t be played here. Try an MP3, M4A or WAV file.') }) }
  const seek = (t: number) => { el.current!.currentTime = t; setTime(t) }

  const drill = useDrill({
    id: track?.id ?? '', time, length, ready: length > 0, speeds: SPEEDS, speed, setSpeed, seek, start,
    halt: () => el.current?.pause(),
    unlock: () => { wire(); const p = el.current!; p.play().catch(() => {}); p.pause() },
    grid, bpm: grid ? gridBpm(grid) : 0,
  })
  stopAll.current = () => { drill.cancel(); el.current?.pause() }
  const { a, z } = drill
  const toggle = () => { if (drill.count) drill.cancel(); else if (playing) el.current!.pause(); else drill.begin() }
  useFrame(playing, () => {
    const p = el.current!
    drill.tick(p.currentTime)
    if (Math.abs(p.currentTime - time) > 0.05) setTime(p.currentTime)
  })

  const work = async (what: string, f: (buf: AudioBuffer, step: (p: number) => void, off: () => boolean) => Promise<void>, from: Blob = track!.blob) => {
    const id = ++job.current, off = () => job.current !== id
    setBusy({ what, p: 0 }); setError('')
    try { const buf = await decode(from); if (!off()) await f(buf, p => { if (!off()) setBusy({ what, p }) }, off) }
    catch { if (!off()) setError('This file can’t be read. Try an MP3, M4A or WAV file.') }
    if (!off()) setBusy(null)
  }
  const detect = (from?: Blob) => work('Finding the chords', async (buf, step, off) => { const x = await mono(buf), r = await analyse(x, FILE_RATE, step, off); if (r) { setTempo(findTempo(x, FILE_RATE)); setFound(r) } }, from)
  const render = (what: string, semi: number, beats: Grid | null) => {
    drill.cancel()
    const swap = (blob: Blob) => {
      const p = el.current!, t = p.currentTime, was = !p.paused
      p.pause(); setSrc(URL.createObjectURL(blob)); setShift(semi); setClick(!!beats)
      p.addEventListener('loadedmetadata', () => { p.currentTime = t; if (was) void p.play() }, { once: true })
    }
    if (!semi && !beats) return swap(track!.blob)
    const ready = semi && keyed.current?.semi === semi ? keyed.current.blob : null
    if (ready && !beats) return swap(ready)
    void work(what, async (buf, step, off) => {
      let ch: Float32Array[] = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i))
      if (semi && !ready) {
        const out = await pitchShift(ch, buf.sampleRate, semi, step, off)
        if (!out || off()) return
        ch = out; keyed.current = { semi, blob: wav(ch, buf.sampleRate) }
      }
      if (off()) return
      swap(beats ? wav(mixClick(ch, buf.sampleRate, beats), buf.sampleRate) : keyed.current!.blob)
    }, ready ?? track!.blob)
  }
  const applyKey = () => render('Changing the key', want, click ? grid : null)
  const setBeats = (g: Grid) => { setGrid(g); render('Moving the click', shift, g) }
  const toggleClick = async (on: boolean) => {
    if (!on) return render('', shift, null)
    if (grid) return render('Adding the click', shift, grid)
    let g: Grid | null = null
    await work('Finding the beat', async (buf, step, off) => {
      const x = await mono(buf); step(0.3)
      await new Promise(r => setTimeout(r, 30))
      if (!off()) g = findBeats(x, FILE_RATE, found?.segments.filter(s => s.chord >= 0 && s.end - s.start > 0.8).map(s => s.start))
    })
    if (!g) return
    if ((g as Grid).times.length < 8) return setError('No steady beat was found in this song.')
    setGrid(g); render('Adding the click', shift, g)
  }

  // Detected on the original file, so names move with the key you chose.
  const moved = (c: number) => (c < 0 ? c : (((Math.floor(c / 8) + shift + 12) % 12) * 8 + (c % 8)))
  const key = found?.key ? { ...found.key, root: (found.key.root + shift + 12) % 12 } : null
  const idx = found ? found.segments.findIndex(s => time >= s.start && time < s.end) : -1
  const seg = idx >= 0 ? found!.segments[idx] : null, after = idx >= 0 ? found!.segments[idx + 1] : undefined
  useEffect(() => { const r = rowRef.current; if (playing && r) { const box = r.parentElement!; box.scrollTo({ top: r.offsetTop - box.clientHeight / 2, behavior: 'smooth' }) } }, [idx, playing])
  const looped = drill.looped
  const toBacking = () => {
    const part = looped ? found!.segments.filter(s => s.end > a! + 0.1 && s.start < z! - 0.1).map(s => ({ ...s, start: Math.max(a!, s.start), end: Math.min(z!, s.end) })) : found!.segments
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
      <Search open={find} fresh={!track && list.length === 0} onOpen={f => void openFind(f)} />
      {find?.from === 'youtube' && <Video key={find.id} find={find} onTitle={(title, artist) => { const f = { ...find, title: title.slice(0, 80), artist: artist.slice(0, 80) }; setFind(f); keep(f) }} />}
      {find?.from === 'youtube' && find.title !== 'YouTube video' && <><a className="btn big" href={chordResults(`${find.title} ${find.artist}`)} target="_blank" rel="noopener">Find chords on the web</a>
        <p className="hint">KLÉVO can’t hear YouTube, so it can’t work these out.</p></>}
      {find && getting !== null && <><h2 className="songname">{find.title}</h2><div className="busy" role="status"><span>Loading the song… {Math.round(getting * 100)}%</span><progress value={getting} /><button className="quiet" onClick={close}>Cancel</button></div></>}
      {lost && <><p className="error" role="alert">{lost}</p><button onClick={() => void openFind(find!)}>Try again</button></>}
      {(find || track) && getting === null && <button className="quiet" onClick={close}>Close this song</button>}
      {!find && <label className="filepick new"><input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac" onChange={e => { void add(e.target.files?.[0]); e.target.value = '' }} /><strong>{track ? 'Open another song' : 'Open a song from your device'}</strong><span>MP3, M4A or WAV. It stays on this device.</span></label>}
      {!track && !find && list.length === 0 && <p className="hint">Search a song or open one from your device to see its chords. You can also slow it down, loop the hard part and change its key.</p>}
      <audio ref={el} src={src || undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onLoadedMetadata={e => { const p = e.currentTarget; p.preservesPitch = true; p.playbackRate = speed / 100; setLength(Number.isFinite(p.duration) ? p.duration : 0) }} onError={() => src && setError('This file can’t be played here. Try an MP3, M4A or WAV file.')} />
      {track && <>
        <h2 className="songname">{track.name}</h2>
        {find && <p className="hint">By {find.artist || 'an artist'} on <a href={find.page} target="_blank" rel="noopener">Audius</a>. Needs internet each time you open it.</p>}
        {found && <NowChord name={seg && seg.chord >= 0 ? chordName(moved(seg.chord), key) : '–'} moving={playing} note={seg && seg.chord >= 0 ? `Notes: ${chordNotes(moved(seg.chord)).map(n => spell(n, key)).join(', ')}. ` : undefined} next={after && chordName(moved(after.chord), key)} soon={!!after && after.start - time <= (0.6 * speed) / 100} />}
        <div className="track">
          {drill.band}
          <input type="range" aria-label="Position in song" min={0} max={length || 1} step={0.01} value={Math.min(time, length || 1)} onChange={e => seek(Number(e.target.value))} />
          <div><span>{clock(time)}</span><span>{clock(length)}</span></div>
        </div>
        <div className="transport dock"><button aria-label="Back 5 seconds" onClick={() => seek(Math.max(0, time - 5))}>−5 s</button><button className={playing || drill.count ? 'big live' : 'big'} aria-label={drill.count ? 'Stop the count-in' : undefined} onClick={toggle}>{drill.count ? `Get ready: ${5 - drill.count}` : playing ? 'Pause' : 'Play'}</button><button aria-label="Forward 5 seconds" onClick={() => seek(Math.min(length, time + 5))}>+5 s</button></div>
        {busy && <div className="busy" role="status"><span>{busy.what}… {Math.round(busy.p * 100)}%</span><progress value={busy.p} /><button className="quiet" onClick={() => { job.current++; setBusy(null) }}>Cancel</button></div>}
        {error && <p className="error" role="alert">{error}</p>}
        {drill.ui}
        <h2>Key and chords</h2>
        {!found && <button className="big" disabled={!!busy} onClick={() => void detect()}>Find the key and chords</button>}
        {found && !key && <p className="hint">No clear chords found in this recording.</p>}
        {found && key && <>
          <div className="found key"><span>Key</span><strong>{keyName(key)}</strong><ScaleNotes k={key} />
            <p>{found.sure ? 'Clear result.' : `Close call. It could also be ${found.others.map(k => keyName({ ...k, root: (k.root + shift + 12) % 12 })).join(' or ')}.`}{Math.abs(found.cents) > 12 ? ` The recording is ${Math.abs(found.cents)} cents ${found.cents < 0 ? 'below' : 'above'} standard tuning.` : ''}</p></div>
          <p className="hint">Tap a chord to jump to it. These are worked out by listening, so check them by ear.</p>
          <div className="timeline">{found.segments.map((s, i) => <button key={i} ref={i === idx ? rowRef : undefined} aria-current={i === idx} onClick={() => seek(s.start + 0.01)}><span>{clock(s.start)}</span><strong>{s.chord < 0 ? '–' : chordName(moved(s.chord), key)}</strong></button>)}</div>
          <button className="big new" onClick={toBacking}>{looped ? 'Jam over the loop’s chords' : 'Jam over these chords'}</button>
          <p className="hint">Makes a backing track at about {Math.round((tempo * speed) / 100)} bpm. Set a loop first to use only that part.</p>
          <button className="quiet" onClick={toSongbook}>Copy these chords to the songbook</button>
        </>}
        <h2>Speed</h2>
        <Stepper label="Playback speed" unit="%" value={speed} min={40} max={150} step={5} onChange={setSpeed} />
        <h2>Click</h2>
        <Toggle label="Click along with the song" on={click} onChange={on => { if (!busy) void toggleClick(on) }} />
        {click && grid && <>
          <p className="hint">{grid.sure ? `Found a beat of about ${gridBpm(grid)} bpm.` : `The beat is hard to hear in this song, so the click may be off. It found about ${gridBpm(grid)} bpm.`} The high click is beat 1 of a bar of four.{eq === 'solo' ? ' “Bass only” also hides the click.' : ''}</p>
          <div className="btns three"><button disabled={!!busy} onClick={() => setBeats(shiftBar(grid))}>Move beat 1</button><button disabled={!!busy || gridBpm(grid) < 60} onClick={() => setBeats(halfTime(grid))}>Half</button><button disabled={!!busy || gridBpm(grid) > 160} onClick={() => setBeats(doubleTime(grid))}>Double</button></div>
        </>}
        <h2>Bass level</h2>
        <Seg label="Bass level" value={eq} options={[...EQ]} onChange={setEq} />
        <h2>Key change</h2>
        <Stepper label="Half steps" value={want} min={-6} max={6} onChange={setWant} />
        {want !== shift && <button className="alt big" disabled={!!busy} onClick={applyKey}>{want === 0 ? 'Go back to the original key' : `Change key by ${want > 0 ? '+' : ''}${want}`}</button>}
      </>}
      {list.length > 0 && <><h2>Your practice songs</h2>{list.map(t => <div className="row" key={t.id}><button className="rowmain" aria-pressed={t.id === track?.id} onClick={() => load(t)}><strong>{t.name}</strong><span>{(t.blob.size / 1e6).toFixed(1)} MB</span></button><Delete what={t.name} onDelete={async () => { await tracks.remove(t.id); set(d => { const { [t.id]: _, ...drills } = d.drills; return { drills } }); setList(await tracks.all()); return () => tracks.put(t).then(tracks.all).then(setList) }} /></div>)}</>}
    </section>
  )
}
