import { useEffect, useRef, useState } from 'react'
import { audioMode, release, takeOver } from '../lib/audio'
import type { Find } from '../lib/search'
import { useWakeLock } from '../lib/wake'
import { Seg, Toggle, clock, useStore } from './kit'

let api: Promise<any> | null = null
/** YouTube's own player, loaded only when a video is opened. */
const loadApi = () => (api ??= new Promise((ok, no) => {
  const w = window as any
  if (w.YT?.Player) return ok(w.YT)
  const s = document.createElement('script')
  w.onYouTubeIframeAPIReady = () => ok(w.YT)
  s.src = 'https://www.youtube.com/iframe_api'
  s.onerror = () => { api = null; s.remove(); no(new Error('offline')) }
  document.head.append(s)
}))
const SPEEDS = [0.5, 0.75, 1, 1.25].map(id => ({ id, name: `${id * 100}%` }))

export function Video({ find, onTitle }: { find: Find; onTitle: (title: string, artist: string) => void }) {
  const { go } = useStore()
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<any>(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [a, setA] = useState<number | null>(null)
  const [z, setZ] = useState<number | null>(null)
  const [loop, setLoop] = useState(true)
  const [error, setError] = useState('')
  const [again, setAgain] = useState(0)
  const title = useRef(onTitle); title.current = onTitle
  const stop = useRef(() => { try { player.current?.pauseVideo?.() } catch { /* not ready yet */ } }).current
  useWakeLock(playing)

  useEffect(() => {
    let off = false, p: any = null
    const spot = document.createElement('div')
    box.current!.replaceChildren(spot); setReady(false); setError('')
    loadApi().then(YT => {
      if (off) return
      p = new YT.Player(spot, {
        videoId: find.id, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { if (off) return; player.current = p; setReady(true); setLength(p.getDuration?.() || 0); const d = p.getVideoData?.(); if (d?.title) title.current(d.title, d.author ?? '') },
          onStateChange: (e: any) => { if (off) return; setPlaying(e.data === 1); if (e.data === 1) { takeOver(stop); audioMode('playback'); setLength(p.getDuration?.() || 0) } },
          onError: (e: any) => { if (!off) setError(e.data === 101 || e.data === 150 ? 'YouTube won’t play this video inside another app. Try another version of the song, or open it on YouTube.' : e.data === 100 ? 'This video was removed or is private. Try another one.' : 'YouTube couldn’t play this video here. Try another one.') },
        },
      })
    }, () => { if (!off) setError('Can’t reach YouTube. Check your internet connection.') })
    return () => { off = true; player.current = null; release(stop); try { p?.destroy?.() } catch { /* already gone */ } }
  }, [find.id, again, stop])

  useEffect(() => {
    const id = setInterval(() => {
      const p = player.current
      if (!p?.getCurrentTime) return
      const t = p.getCurrentTime() || 0
      if (playing && loop && a !== null && z !== null && t >= z) { p.seekTo(a, true); setTime(a) } else setTime(t)
    }, 100)
    return () => clearInterval(id)
  }, [playing, loop, a, z])

  const seek = (t: number) => { const to = Math.max(0, Math.min(length || t, t)); player.current?.seekTo(to, true); setTime(to) }
  const toggle = () => {
    if (playing) return player.current.pauseVideo()
    if (loop && a !== null && z !== null && (time < a || time >= z)) seek(a)
    player.current.playVideo()
  }
  const fast = (s: number) => { setSpeed(s); player.current?.setPlaybackRate(s) }

  return (
    <>
      <div className="video new" ref={box} />
      {error && <><p className="error" role="alert">{error}</p><div className="btns"><button onClick={() => setAgain(n => n + 1)}>Try again</button><a className="btn" href={`https://www.youtube.com/watch?v=${find.id}`} target="_blank" rel="noopener">Open on YouTube</a></div></>}
      <h2 className="songname">{find.title}</h2>
      <div className="track">
        {a !== null && length > 0 && <i style={{ left: `${(a / length) * 100}%`, width: `${(((z ?? length) - a) / length) * 100}%` }} />}
        <input type="range" aria-label="Position in song" disabled={!ready} min={0} max={length || 1} step={0.1} value={Math.min(time, length || 1)} onChange={e => seek(Number(e.target.value))} />
        <div><span>{clock(time)}</span><span>{clock(length)}</span></div>
      </div>
      <div className="transport dock"><button aria-label="Back 5 seconds" disabled={!ready} onClick={() => seek(time - 5)}>−5 s</button><button className={playing ? 'big live' : 'big'} disabled={!ready} onClick={toggle}>{playing ? 'Pause' : 'Play'}</button><button aria-label="Forward 5 seconds" disabled={!ready} onClick={() => seek(time + 5)}>+5 s</button></div>
      <h2>Loop a section</h2>
      <div className="btns three"><button disabled={!ready} aria-pressed={a !== null} onClick={() => { setA(time); if (z !== null && z <= time) setZ(null) }}>Start{a !== null ? ` ${clock(a)}` : ' here'}</button><button aria-pressed={z !== null} disabled={a === null || time <= a + 0.5} onClick={() => { setZ(time); setLoop(true) }}>End{z !== null ? ` ${clock(z)}` : ' here'}</button><button disabled={a === null} onClick={() => { setA(null); setZ(null) }}>Clear</button></div>
      {a !== null && z !== null && <Toggle label="Repeat the loop" on={loop} onChange={setLoop} />}
      <h2>Speed</h2>
      <Seg label="Speed" value={speed} options={SPEEDS} onChange={fast} />
      <h2>Key and chords</h2>
      <p className="hint">YouTube doesn’t share the sound with other apps, so bass level, key change and chord finding work only with Audius songs and your own files. To find the chords here, play the video on another device and use the live chord detector.</p>
      <button onClick={() => go('chords')}>Open the chord detector</button>
    </>
  )
}
