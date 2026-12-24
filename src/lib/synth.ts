import { audio } from './audio'
import { output } from './fx'
import { midiToFreq } from './music'
import type { Row } from './styles'

let bus: GainNode | null = null
let noise: AudioBuffer | null = null

/** Everything plays through one limiter, so stacked sounds never distort. */
export function mix(): GainNode {
  const c = audio()
  if (!bus) {
    bus = c.createGain()
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.002
    bus.connect(limit).connect(output())
  }
  return bus
}
export function channel(volume = 1) {
  const g = audio().createGain()
  g.gain.value = volume
  g.connect(mix())
  return g
}

function env(at: number, peak: number, len: number, out: AudioNode, attack = 0.003) {
  const g = audio().createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(peak, at + attack)
  g.gain.exponentialRampToValueAtTime(peak * 0.001, at + len)
  g.connect(out)
  return g
}
function osc(type: OscillatorType, freq: number, at: number, len: number, to: AudioNode) {
  const o = audio().createOscillator()
  o.type = type; o.frequency.setValueAtTime(freq, at)
  o.connect(to); o.start(at); o.stop(at + len + 0.02)
  return o
}

export function bass(midi: number, at: number, len: number, out: AudioNode, vol = 1, slap = false) {
  const c = audio(), f = midiToFreq(midi)
  const g = env(at, 0.55 * vol, Math.max(0.12, len), out)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'; lp.Q.value = slap ? 4 : 1
  lp.frequency.setValueAtTime(slap ? 5000 : 1400, at)
  lp.frequency.exponentialRampToValueAtTime(slap ? 700 : 350, at + 0.25)
  lp.connect(g)
  osc('sawtooth', f, at, len, lp)
  const sub = c.createGain(); sub.gain.value = 0.6; sub.connect(g)
  osc('sine', f, at, len, sub)
}

export function keys(notes: number[], at: number, len: number, out: AudioNode, vol = 1) {
  for (const n of notes) {
    const g = env(at, (0.22 * vol) / Math.sqrt(notes.length), len, out, 0.008)
    osc('triangle', midiToFreq(n), at, len, g)
    const h = env(at, (0.07 * vol) / Math.sqrt(notes.length), len * 0.5, out, 0.004)
    osc('sine', midiToFreq(n + 12), at, len * 0.5, h)
  }
}

function hiss(at: number, len: number, type: BiquadFilterType, freq: number, peak: number, out: AudioNode) {
  const c = audio()
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const s = c.createBufferSource(), f = c.createBiquadFilter()
  s.buffer = noise; f.type = type; f.frequency.value = freq
  s.connect(f).connect(env(at, peak, len, out, 0.001))
  s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02)
}

export function drum(row: Row, at: number, out: AudioNode) {
  if (row === 'kick') {
    const o = osc('sine', 150, at, 0.3, env(at, 0.9, 0.3, out, 0.001))
    o.frequency.exponentialRampToValueAtTime(48, at + 0.09)
    hiss(at, 0.02, 'lowpass', 3000, 0.3, out)
  } else if (row === 'snare') {
    osc('triangle', 190, at, 0.12, env(at, 0.35, 0.12, out, 0.001))
    hiss(at, 0.18, 'highpass', 1500, 0.4, out)
  } else if (row === 'hat') hiss(at, 0.05, 'highpass', 7500, 0.2, out)
  else if (row === 'open') hiss(at, 0.3, 'highpass', 7000, 0.18, out)
  else for (const d of [0, 0.012, 0.024]) hiss(at + d, d === 0.024 ? 0.15 : 0.02, 'bandpass', 1500, 0.45, out)
}

/** Plays one note now; used wherever a tap should make a sound. */
export function pluck(midi: number, len = 1.2, slap = false) {
  const c = audio()
  if (midi < 60) bass(midi, c.currentTime + 0.02, len, mix(), 1, slap)
  else keys([midi], c.currentTime + 0.02, len, mix(), 3)
}
