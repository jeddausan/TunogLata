/**
 * A metronome that keeps clicking while another app is in front. Phones pause an app's live sound
 * there, but let an audio track play on, so the click is made into a track and looped.
 */
import { audio, audioMode, playClick, type Metronome } from './audio'
import { Sequencer, type Click, type MetroConfig, type SoundId } from './rhythm'
import { wav } from './shift'

const RATE = 22050, SHORTEST = 150, LONGEST = 600

/** Every click of the track: whole bars, so that it joins up when it starts again. */
export function loopClicks(config: MetroConfig): { clicks: Click[]; secs: number } {
  let now = config, reached = -1
  const seq = new Sequencer(0, () => now, bpm => { now = { ...now, bpm } }), clicks: Click[] = []
  const period = config.silent.on ? config.silent.play + config.silent.mute : 1
  while (seq.next < LONGEST) {
    clicks.push(...seq.advance(seq.next + 0.001))
    // The speed trainer is given time to get to its target and stay there a while.
    if (reached < 0 && (!config.trainer.on || now.bpm === config.trainer.target)) reached = config.trainer.on ? seq.next : 0
    const barEnd = seq.beat >= now.beats.length && (seq.bar + 1) % period === 0
    if (barEnd && reached >= 0 && seq.next >= reached + SHORTEST) break
  }
  return { clicks, secs: seq.next }
}

const kind = (k: Click) => (k.sub ? 'sub' : k.level === 2 ? 'accent' : 'beat')
/** Each kind of click is made once, then copied to every place it belongs. */
async function track(config: MetroConfig, sound: SoundId) {
  const { clicks, secs } = loopClicks(config)
  const one = async (level: 1 | 2, sub: number) => {
    const c = new OfflineAudioContext(1, Math.ceil(RATE * 0.25), RATE)
    playClick(c, c.destination, { time: 0, level, sub, silent: false }, sound)
    return (await c.startRendering()).getChannelData(0)
  }
  const [accent, beat, sub] = await Promise.all([one(2, 0), one(1, 0), one(1, 1)]), made = { accent, beat, sub }
  const out = new Float32Array(Math.round(secs * RATE))
  for (const k of clicks) {
    if (k.silent || !k.level) continue
    const x = made[kind(k)], at = Math.round(k.time * RATE)
    for (let i = 0; i < x.length && at + i < out.length; i++) out[at + i] += x[i] * config.volume
  }
  return { clicks, blob: wav([out], RATE) }
}

/** Must be called from a tap: a phone lets a sound start later only if it was first started by one. */
export function startLoop(get: () => MetroConfig, setBpm: (n: number) => void, ended: () => void): Metronome {
  audioMode('playback')
  const el = new Audio()
  el.src = URL.createObjectURL(wav([new Float32Array(2205)], RATE))
  el.loop = true
  void el.play().catch(() => {})
  let clicks: Click[] = [], at = 0, made: MetroConfig | null = null, shown = 0, stopped = false, job = 0, changed = 0, seen = ''
  const load = async () => {
    const id = ++job, config = get(), next = await track(config, config.sound)
    if (stopped || id !== job) return
    const old = el.src
    el.src = URL.createObjectURL(next.blob); URL.revokeObjectURL(old)
    clicks = next.clicks; at = 0; made = config; shown = config.bpm
    await el.play().catch(() => { if (!stopped && id === job) ended() })
  }
  seen = JSON.stringify(get())
  void load()
  // A changed setting makes a new track. The speed trainer's own changes are already in this one.
  const watch = setInterval(() => {
    const config = get(), text = JSON.stringify(config)
    if (text !== seen) { seen = text; if (!made || text !== JSON.stringify({ ...made, bpm: shown })) changed = Date.now() }
    if (changed && Date.now() - changed > 300) { changed = 0; void load() }
  }, 100)
  // The lock screen's pause button, or a phone call, stops the track.
  el.onpause = () => { setTimeout(() => { if (!stopped && el.paused) ended() }, 500) }
  const current = () => {
    const t = el.currentTime
    if (at >= clicks.length || clicks[at].time > t) at = 0
    while (at + 1 < clicks.length && clicks[at + 1].time <= t) at++
    return clicks[at]
  }
  return {
    now() {
      if (el.paused || !clicks.length) return null
      const k = current()
      if (k.bpm !== shown) { shown = k.bpm; setBpm(k.bpm) }
      return k
    },
    stop() { stopped = true; clearInterval(watch); el.pause(); URL.revokeObjectURL(el.src) },
    peek() {
      if (el.paused || !clicks.length) return null
      current()
      const t = el.currentTime, k = clicks.slice(at).find(k => !k.sub && k.time > t)
      return k ? { next: audio().currentTime + k.time - t, beat: k.beat, bar: k.bar, config: get() } : null
    },
    align() { /* followers use the live click, which can be moved */ },
  }
}
/** Phones and tablets, where live sound stops in the background. Computers keep it going. */
export const needsLoop = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
