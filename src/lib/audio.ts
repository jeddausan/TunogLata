import { borrowInput, inputLost } from './input'
import { Sequencer, barShift, type Click, type MetroConfig, type SoundId } from './rhythm'

let ctx: AudioContext | null = null

let stopCurrent: (() => void) | null = null
/** Only one tool sounds at a time: starting one stops whatever was playing. */
export function takeOver(stop: () => void) {
  if (stopCurrent !== stop) stopCurrent?.()
  stopCurrent = stop
}
export function release(stop: () => void) { if (stopCurrent === stop) stopCurrent = null }

/** One shared context. Call from a tap, since phones block audio until then. */
/** Runs when the player comes back to the app, and on each tap, since some phones wait for one. Returns how to stop. */
function onReturn(f: () => void) {
  const go = () => { if (document.visibilityState === 'visible') f() }
  const on = [[document, 'visibilitychange'], [document, 'pointerdown'], [document, 'keydown'], [window, 'focus'], [window, 'pageshow']] as const
  on.forEach(([t, e]) => t.addEventListener(e, go))
  return () => on.forEach(([t, e]) => t.removeEventListener(e, go))
}
export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    // Phone calls and other apps can pause audio; pick it up again on return, or at the next tap.
    onReturn(() => { if (ctx!.state !== 'running') void ctx!.resume() })
  }
  if (ctx.state !== 'running') void ctx.resume()
  return ctx
}

/** On iPhone this keeps sound on when the ring switch is set to silent. */
export function audioMode(type: 'playback' | 'play-and-record') {
  const s = (navigator as any).audioSession
  if (s) try { s.type = type } catch { /* not supported */ }
}

// ---- Reference tone ----

/** A sustained tone rich in overtones, so a low B is audible even on a phone speaker. */
export function startTone(freq: number): () => void {
  const c = audio()
  const osc = c.createOscillator()
  const amps = [0, 0.5, 1, 0.8, 0.55, 0.4, 0.28, 0.2, 0.14, 0.1, 0.07, 0.05]
  osc.setPeriodicWave(c.createPeriodicWave(new Float32Array(amps.length), new Float32Array(amps)))
  osc.frequency.value = freq
  const g = c.createGain()
  g.gain.setValueAtTime(0, c.currentTime)
  g.gain.linearRampToValueAtTime(0.5, c.currentTime + 0.03)
  osc.connect(g).connect(c.destination)
  osc.start()
  return () => {
    g.gain.cancelScheduledValues(c.currentTime)
    g.gain.setTargetAtTime(0, c.currentTime, 0.03)
    osc.stop(c.currentTime + 0.25)
  }
}

// ---- Microphone ----

export interface Mic { gain: GainNode; analyser: AnalyserNode; rate: number; stream: MediaStream; close: () => void }

export function micProblem(e: unknown): string {
  const n = (e as DOMException)?.name
  if (n === 'NotFoundError') return 'No microphone was found on this device.'
  if (n === 'NotReadableError') return 'Another app is using the microphone. Close it and try again.'
  if (n === 'NotSupportedError') return 'This browser gives no microphone access here. Open KLÉVO in Chrome or Safari at its https address.'
  if ((window as any).claude) return 'The Claude app does not let this preview use the microphone. Use the KLÉVO website in Chrome or Safari. Reference tones and audio files still work here.'
  return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.'
}

export async function openMic(): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No microphone access', 'NotSupportedError')
  audioMode('play-and-record')
  const c = audio()
  let lent = await borrowInput()
  let src = c.createMediaStreamSource(lent.stream)
  const analyser = c.createAnalyser()
  analyser.fftSize = 16384
  const gain = c.createGain()
  src.connect(gain).connect(analyser)
  // A phone may take the microphone while another app is in front. Open it again, keeping what listens to it connected.
  let closed = false, opening = false, wait: ReturnType<typeof setTimeout> | undefined
  const revive = async () => {
    if (closed || opening || document.visibilityState !== 'visible' || !inputLost(lent.stream)) return
    opening = true
    try {
      const next = await borrowInput()
      if (closed) next.giveBack()
      else { src.disconnect(); lent.giveBack(); lent = next; src = c.createMediaStreamSource(next.stream); src.connect(gain); watch() }
    } catch { /* tried again at the next tap */ }
    opening = false
  }
  // A moment's grace, because a muted microphone often comes back by itself.
  const soon = () => { clearTimeout(wait); wait = setTimeout(() => void revive(), 600) }
  const watch = () => lent.stream.getAudioTracks?.().forEach(t => t.addEventListener('ended', soon))
  watch()
  const stop = onReturn(soon)
  return {
    gain, analyser, rate: c.sampleRate, get stream() { return lent.stream },
    // The phone leaves recording mode only when nothing else is still listening.
    close: () => { closed = true; clearTimeout(wait); stop(); src.disconnect(); if (lent.giveBack()) audioMode('playback') },
  }
}

/** Keeps everything the microphone hears, stamped with the audio clock. */
export interface Capture { rate: number; /** Audio clock time up to which sound has arrived. */ until: () => number; read: (from: number, to: number) => Float32Array; drop: (before: number) => void; close: () => void }

export async function capture(mic: Mic): Promise<Capture> {
  const c = audio(), rate = c.sampleRate
  let parts: { at: number; d: Float32Array }[] = []
  const add = (at: number, d: Float32Array) => { parts.push({ at, d }) }
  const silent = c.createGain()
  silent.gain.value = 0
  silent.connect(c.destination)
  let node: AudioNode
  const url = URL.createObjectURL(new Blob([`registerProcessor('tunoglata-capture',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0;this.f=0}process(i){const x=i[0][0];if(!this.n)this.f=currentFrame;if(x)this.b.set(x,this.n);this.n+=128;if(this.n===2048){this.port.postMessage({f:this.f,d:this.b},[this.b.buffer]);this.b=new Float32Array(2048);this.n=0}return true}})`], { type: 'text/javascript' }))
  try {
    await c.audioWorklet.addModule(url)
    const w = new AudioWorkletNode(c, 'tunoglata-capture', { channelCount: 1, channelCountMode: 'explicit' })
    w.port.onmessage = e => add(e.data.f, e.data.d)
    node = w
  } catch {
    // Older browsers.
    const p = c.createScriptProcessor(2048, 1, 1)
    p.onaudioprocess = e => add(Math.round(c.currentTime * rate) - 2048, new Float32Array(e.inputBuffer.getChannelData(0)))
    node = p
  } finally { URL.revokeObjectURL(url) }
  mic.analyser.connect(node)
  node.connect(silent)
  return {
    rate,
    until: () => { const l = parts[parts.length - 1]; return l ? (l.at + l.d.length) / rate : 0 },
    read(from, to) {
      const a = Math.round(from * rate), out = new Float32Array(Math.max(0, Math.round(to * rate) - a))
      for (const p of parts) {
        const at = p.at - a
        if (at >= out.length || at + p.d.length <= 0) continue
        const skip = Math.max(0, -at)
        out.set(p.d.subarray(skip, Math.min(p.d.length, out.length - at)), at + skip)
      }
      return out
    },
    drop(before) { const f = before * rate; parts = parts.filter(p => p.at + p.d.length > f) },
    close() { node.disconnect(); silent.disconnect(); if ('port' in node) (node as AudioWorkletNode).port.onmessage = null; parts = [] },
  }
}

// ---- Metronome ----

const LOOKAHEAD = 0.15
const TICK_MS = 25

/** Timer in a worker: page timers are slowed down when the app is in the background. */
export function makeTicker(fn: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${TICK_MS})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = fn
    let fallback = 0
    w.onerror = () => { fallback ||= window.setInterval(fn, TICK_MS) }
    return () => { w.terminate(); URL.revokeObjectURL(url); clearInterval(fallback) }
  } catch {
    const id = setInterval(fn, TICK_MS)
    return () => clearInterval(id)
  }
}

/** One click of the chosen sound. Accents are higher and louder; clicks inside the beat are softer. */
export function playClick(c: BaseAudioContext, out: AudioNode, k: Pick<Click, 'time' | 'level' | 'sub' | 'silent'>, sound: SoundId) {
  if (k.silent || k.level === 0) return
  const main = k.sub === 0, accent = main && k.level === 2
  const peak = main ? (accent ? 1 : 0.65) : 0.25
  const tone = (type: OscillatorType, freq: number, len: number, vol: number) => {
    const osc = c.createOscillator(), g = c.createGain()
    osc.type = type; osc.frequency.value = freq
    g.gain.setValueAtTime(0, k.time)
    g.gain.linearRampToValueAtTime(peak * vol, k.time + 0.001)
    g.gain.exponentialRampToValueAtTime(0.0005, k.time + len)
    osc.connect(g).connect(out); osc.start(k.time); osc.stop(k.time + len + 0.01)
  }
  const up = accent ? 1.5 : main ? 1 : 0.75
  if (sound === 'wood') { tone('sine', 900 * up, 0.05, 1); tone('sine', 2250 * up, 0.02, 0.5) }
  else if (sound === 'cowbell') { tone('square', 562 * (accent ? 1.12 : 1), 0.16, 0.3); tone('square', 845 * (accent ? 1.12 : 1), 0.16, 0.3) }
  else if (sound === 'digital') tone('square', accent ? 2000 : 1000, 0.035, 0.4)
  else tone(main ? 'triangle' : 'sine', main ? (accent ? 1760 : 1175) : 880, 0.06, 1)
}

export function startMetronome(get: () => MetroConfig, setBpm: (n: number) => void) {
  audioMode('playback')
  const c = audio()
  const out = c.createGain()
  out.gain.value = get().volume
  out.connect(c.destination)
  let seq: Sequencer | null = null
  let queue: Click[] = []
  let current: Click | null = null

  const tick = () => {
    if (c.state !== 'running') return
    const now = c.currentTime
    seq ??= new Sequencer(now + 0.1, get, setBpm)
    // After an interruption such as a phone call, carry on from now instead of rushing to catch up.
    if (seq.next < now - 0.05) seq.next = now + 0.1
    out.gain.setTargetAtTime(get().volume, now, 0.01)
    for (const k of seq.advance(now + LOOKAHEAD)) { playClick(c, out, k, get().sound); queue.push(k) }
  }
  const stopTicker = makeTicker(tick)
  tick()
  return {
    /** The click being heard now, for the beat display. */
    now(): Click | null {
      const t = c.currentTime - (c.outputLatency || 0)
      while (queue.length && queue[0].time <= t) current = queue.shift()!
      return current
    },
    stop() { stopTicker(); out.disconnect(); queue = [] },
    /** The next beat not yet scheduled, for devices playing along. */
    peek: () => (seq ? { next: seq.next, beat: seq.beat, bar: seq.bar, config: get() } : null),
    /** Lines this click up with a leader whose beat `beat` of bar `bar` falls at `at`. */
    align(at: number, beat: number, bar: number) {
      seq ??= new Sequencer(c.currentTime + 0.1, get, setBpm)
      const { beats, bpm } = get(), len = 60 / bpm
      seq.next += barShift(seq.next, seq.beat, beats.length, len, at, beat)
      while (seq.next < c.currentTime + 0.02) { seq.next += len; seq.beat++ }
      seq.bar = Math.max(0, bar + Math.round((seq.next - at - (seq.beat - beat) * len) / (beats.length * len)))
    },
  }
}
export type Metronome = ReturnType<typeof startMetronome>

// ---- Step player for grooves and backing tracks ----

/**
 * Calls `play(bar, step, barStart)` for each sixteenth just before it is due. Reads the tempo at every
 * bar line, so a change of speed lands in time. `at` reports the step being heard, for the display.
 */
export function startSteps(bpm: () => number, play: (bar: number, step: number, barStart: number) => void, mode: 'playback' | 'keep' = 'playback') {
  if (mode === 'playback') audioMode('playback')
  const c = audio()
  let bar = 0, step = 0, start = -1, tempo = bpm()
  let queue: { t: number; bar: number; step: number }[] = []
  let cur: { bar: number; step: number } | null = null
  const tick = () => {
    if (c.state !== 'running') return
    if (start < 0) start = c.currentTime + 0.12
    let len = 15 / tempo
    if (start + step * len < c.currentTime - 0.1) start = c.currentTime + 0.1 - step * len
    while (start + step * len < c.currentTime + LOOKAHEAD) {
      play(bar, step, start)
      queue.push({ t: start + step * len, bar, step })
      if (++step === 16) { start += 16 * len; step = 0; bar++; tempo = bpm(); len = 15 / tempo }
    }
  }
  const stop = makeTicker(tick)
  tick()
  return {
    at() { const t = c.currentTime - (c.outputLatency || 0); while (queue.length && queue[0].t <= t) cur = queue.shift()!; return cur },
    tempo: () => tempo,
    /** The sixteenth nearest to what is heard this moment, counted from the start. */
    nearest() { return Math.round(bar * 16 + (c.currentTime - (c.outputLatency || 0) - start) / (15 / tempo)) },
    stop() { stop(); queue = [] },
  }
}
