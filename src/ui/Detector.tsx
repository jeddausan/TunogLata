import { useEffect, useRef, useState } from 'react'
import { LiveHarmony, alternatives, chordName, chordNotes, fits, keyName, likelyChords, sameNotes, scaleOf, spell, type Key } from '../lib/harmony'
import { clampBpm } from '../lib/rhythm'
import { readSong } from '../lib/songkey'
import { micProblem, openMic, release, takeOver, type Mic } from '../lib/audio'
import { useWakeLock } from '../lib/wake'
import { useFrame, useStore } from './kit'

export const ScaleNotes = ({ k }: { k: Key }) => <div className="notes" aria-label={`Notes of ${keyName(k)}`}>{scaleOf(k).map((n, i) => <span key={n} className={i ? '' : 'root'}>{spell(n, k)}</span>)}</div>

export function Detector() {
  const { data, set, go, say, open } = useStore()
  // A song picked in the search: its published key is known before anything is heard.
  const [song] = useState(() => readSong(open))
  const [mic, setMic] = useState<Mic | null>(null)
  const [error, setError] = useState('')
  const [chord, setChord] = useState(-1)
  const [keys, setKeys] = useState<Key[] | null>(null)
  const [past, setPast] = useState<number[]>([])
  const ref = useRef<Mic | null>(null)
  const live = useRef(new LiveHarmony())
  const buf = useRef(new Float32Array(16384))
  const last = useRef({ t: 0, chord: -1, since: 0 })
  const alive = useRef(true)
  useWakeLock(!!mic)
  const stop = useRef(() => { ref.current?.close(); ref.current = null; setMic(null); setChord(-1) }).current
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); release(stop) } }, [stop])
  const reset = () => { live.current = new LiveHarmony(12 * Math.log2(data.a4 / 440)); setKeys(null); setPast([]); setChord(-1); last.current = { t: 0, chord: -1, since: 0 } }

  const start = async () => {
    if (mic) return stop()
    setError(''); takeOver(stop)
    try { const m = await openMic(); if (!alive.current) return m.close(); if (!past.length) reset(); last.current.t = 0; ref.current = m; setMic(m) } catch (e) { setError(micProblem(e)) }
  }
  useFrame(!!mic, () => {
    const now = performance.now(), l = last.current
    if (now - l.t < 100) return
    const dt = l.t ? Math.min(0.3, (now - l.t) / 1000) : 0.1
    l.t = now
    mic!.analyser.getFloatTimeDomainData(buf.current)
    live.current.push(buf.current, mic!.rate, dt)
    const c = live.current.chord
    if (c !== l.chord) { l.chord = c; l.since = now }
    // Show a chord once it has held briefly, so passing blips never appear.
    if (now - l.since >= 250 && c !== chord) { setChord(c); if (c >= 0) setPast(p => (p[p.length - 1] === c ? p : [...p.slice(-15), c])) }
    const k = live.current.key()
    if (k) { const next = [k[0], ...alternatives(k)]; if (!keys || next.some((x, i) => keyName(x) !== keyName(keys[i]))) setKeys(next) }
  })
  const heard = keys?.[0] ?? null, key = song?.key ?? heard

  return (
    <section className="page">
      {song && <div className="block songkey">
        <div className="between"><div><h2>{song.title}</h2><small>{song.artist}</small></div><button className="quiet" onClick={() => go('songs/play')}>Another song</button></div>
        <div className="info"><div><small>Key</small><strong>{song.key ? keyName(song.key) : 'Not listed'}</strong></div><div><small>Tempo</small><strong>{song.bpm ? `${song.bpm} bpm` : 'Not listed'}</strong></div></div>
        {song.bpm && <button onClick={() => { const bpm = clampBpm(song.bpm!); set(d => ({ metro: { ...d.metro, bpm } })); say(`Metronome set to ${bpm} bpm`) }}>Use this tempo in Metronome</button>}
        <small>Key and tempo from <a href={song.page} target="_blank" rel="noopener">GetSongBPM</a></small>
      </div>}
      <div className="found">
        <span>Chord now</span>
        <strong className={chord < 0 ? 'none' : ''}>{chord < 0 ? '–' : chordName(chord, key)}</strong>
        <p>{chord < 0 ? (mic ? 'Listening. Play or play back some chords.' : 'Hold your phone near the music.') : `Notes: ${chordNotes(chord).map(n => spell(n, key)).join(', ')}`}</p>
      </div>
      {key && <div className="block"><h2>Likely chords in {keyName(key)}</h2>
        <div className="chips static likely">{likelyChords(key).map(c => <span key={c} className={fits(chord, c) ? 'now' : past.some(p => fits(p, c)) ? 'heard' : ''}>{chordName(c, key)}</span>)}</div>
        <p className="hint">Chords that often fit this key, not the song’s own chart. {past.length ? 'Brighter ones were heard.' : 'Listen to find the ones it really uses.'}</p>
        {song?.key && heard && !sameNotes(song.key, heard) && <p className="hint">This sounds more like {keyName(heard)}. It may be a live or retuned version, so trust what you hear.</p>}
      </div>}
      <div className="found key new">
        <span>{song ? 'Key heard' : 'Key'}</span>
        <strong className={heard ? '' : 'none'}>{heard ? keyName(heard) : '–'}</strong>
        {heard ? <><ScaleNotes k={heard} /><p>Could also be {keys!.slice(1).map(keyName).join(' or ')}.</p></> : <p>Needs about 5 seconds of music. It gets surer the longer it listens.</p>}
      </div>
      {past.length > 0 && <><h2>Chords heard</h2><div className="chips static">{past.map((c, i) => <span key={i}>{chordName(c, key)}</span>)}</div></>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dock"><button className={mic ? 'big live' : 'big'} onClick={start}>{mic ? 'Stop listening' : 'Listen with the microphone'}</button></div>
      {past.length > 0 && <button className="quiet" onClick={reset}>Start over with a new song</button>}
      <button className="big alt new" onClick={() => go('songs/play')}>Use an audio file instead</button>
      <p className="hint">A file gives the best result: you get every chord with its time. Detection is a good guess, not a certainty, so trust your ears on busy songs.</p>
    </section>
  )
}
