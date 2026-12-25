/** The player's instrument, heard through their channel strip and the effects. One at a time, shared by every screen. */
import { audio, openMic, micProblem, type Mic } from './audio'
import { output } from './fx'
import type { Strip } from './strip'
import { feedbackGuard } from './feedback'

interface Live { set: (s: Strip, level: number) => void; peak: () => number; close: () => void }
let live: Live | null = null, turn = 0
let now: { strip: Strip; level: number } | null = null
const watchers = new Set<() => void>()
const tell = () => watchers.forEach(f => f())
export const onLive = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }
export const isLive = () => !!live
const howls = new Set<() => void>()
/** Told when the sound was cut because it was feeding back. */
export const onFeedback = (f: () => void) => { howls.add(f); return () => { howls.delete(f) } }
/** A take in progress is metered too, even when the player isn't listening to themselves. */
let tape: AnalyserNode | null = null
export const meterTake = (a: AnalyserNode | null) => { tape = a }
export const isTaping = () => !!tape
export const isMetering = () => !!live || !!tape || !!idle
/** The input opened only to move the peak meter: nothing is played back or kept. Shared by whoever wants it. */
let idle: Mic | null = null, wanted = 0, opening = 0, problem = ''
export const meterProblem = () => problem
async function openIdle() {
  const mine = ++opening
  try {
    const mic = await openMic()
    if (mine !== opening || !wanted) return mic.close()
    idle?.close(); idle = mic; problem = ''
  } catch (e) { if (mine !== opening) return; problem = micProblem(e) }
  tell()
}
function closeIdle() { opening++; idle?.close(); idle = null }
/** Meters the input until the returned function is called. */
export function watchInput() {
  wanted++
  if (!idle) void openIdle()
  let done = false
  return () => { if (!done) { done = true; if (!--wanted) closeIdle() } }
}
const loudest = (a: AnalyserNode, buf: Float32Array<ArrayBuffer>) => {
  a.getFloatTimeDomainData(buf)
  let m = 0
  for (const v of buf) m = Math.max(m, Math.abs(v))
  return m > 0 ? Math.max(-100, 20 * Math.log10(m)) : -100
}
let taped: Float32Array<ArrayBuffer> | null = null
/** Loudest recent sample in dB: after the strip while listening, or straight from the input while only recording. */
export const livePeak = () => {
  if (live) return live.peak()
  const a = tape ?? idle?.analyser
  if (!a) return -100
  if (taped?.length !== a.fftSize) taped = new Float32Array(a.fftSize)
  return loudest(a, taped)
}

async function open(strip: Strip, level: number): Promise<void> {
  const mine = ++turn
  const mic = await openMic()
  if (mine !== turn) return mic.close()
  const c = audio()
  const pad = c.createGain(), cut = c.createBiquadFilter(), gain = c.createGain(), low = c.createBiquadFilter(), mid = c.createBiquadFilter(), high = c.createBiquadFilter(), meter = c.createAnalyser(), pan = c.createStereoPanner(), vol = c.createGain()
  cut.type = 'highpass'; low.type = 'lowshelf'; low.frequency.value = 100; mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.8; high.type = 'highshelf'; high.frequency.value = 8000
  meter.fftSize = 1024; vol.gain.value = 0
  mic.gain.connect(pad).connect(cut).connect(gain).connect(low).connect(mid).connect(high).connect(meter)
  high.connect(pan).connect(vol).connect(output())
  const buf = new Float32Array(1024)
  live = {
    set: (s, l) => {
      const to = (a: AudioParam, v: number) => a.setTargetAtTime(v, c.currentTime, 0.02)
      to(pad.gain, s.pad ? 0.05 : 1); to(cut.frequency, s.lowcut ? 80 : 10); to(gain.gain, 10 ** (s.gain / 20))
      to(low.gain, s.low); to(mid.gain, s.mid); to(high.gain, s.high); to(pan.pan, s.pan / 100); to(vol.gain, s.mute || s.held ? 0 : 1.5 * l / 100)
    },
    peak: () => loudest(meter, buf),
    close: () => { clearInterval(watch); vol.disconnect(); mic.close() },
  }
  live.set(now?.strip ?? strip, now?.level ?? level)
  const howling = feedbackGuard()
  const watch = setInterval(() => { if (live && howling(live.peak())) { stopLive(); howls.forEach(f => f()) } }, 100)
  tell()
}

export function startLive(strip: Strip, level: number) {
  stopLive()
  now = { strip, level }
  return open(strip, level)
}
export function stopLive() {
  turn++
  if (!live) return
  live.close(); live = null; tell()
}
export function setStrip(strip: Strip, level: number) { now = { strip, level }; live?.set(strip, level) }
/** Opens the input again, after a different one was chosen. */
export function restartLive() { if (wanted) { closeIdle(); void openIdle() } if (live && now) { const n = now; stopLive(); void open(n.strip, n.level).catch(() => tell()) } }
