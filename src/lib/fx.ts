/** Effects and EQ on everything the app plays: EQ, compressor, delay, reverb, limiter, then the output meters. */
import { audio } from './audio'

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
export type Space = 'Room' | 'Hall' | 'Plate'
export const NOTE_LENGTHS = { '1/2 note': 2, '1/4 note': 1, '1/8 dotted': 0.75, '1/8 note': 0.5, '1/16 note': 0.25 }
export type NoteLength = keyof typeof NOTE_LENGTHS
export interface Fx {
  on: boolean; preset: string; eq: number[]
  reverb: { on: boolean; space: Space; mix: number; decay: number }
  delay: { on: boolean; note: NoteLength; feedback: number }
  comp: { on: boolean; threshold: number; gain: number }
  limiter: boolean
}
type Sound = Omit<Fx, 'on' | 'preset'>
const p = (eq: number[], reverb: [boolean, Space, number, number], delay: [boolean, NoteLength, number], comp: [boolean, number, number], limiter = false): Sound => ({
  eq, reverb: { on: reverb[0], space: reverb[1], mix: reverb[2], decay: reverb[3] }, delay: { on: delay[0], note: delay[1], feedback: delay[2] }, comp: { on: comp[0], threshold: comp[1], gain: comp[2] }, limiter,
})
export const FX_PRESETS: Record<string, Sound> = {
  Flat: p([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [false, 'Hall', 25, 2], [false, '1/4 note', 30], [false, -18, 0]),
  'Warm Bass': p([2, 4, 5, 2, 0, -2, -1, 0, -2, -4], [false, 'Room', 12, 0.8], [false, '1/4 note', 20], [true, -20, 3]),
  'Slap Bass': p([1, 4, 2, -3, -5, -3, 2, 5, 4, 2], [false, 'Room', 10, 0.6], [false, '1/8 note', 20], [true, -24, 4], true),
  'Fingerstyle Jazz': p([0, 2, 3, 3, 1, 0, -1, -3, -5, -6], [true, 'Room', 18, 1.1], [false, '1/4 note', 20], [true, -18, 2]),
  'Warm Acoustic Guitar': p([-1, 1, 3, 0, -2, -4, -1, 2, 4, 5], [true, 'Hall', 32, 2.4], [false, '1/4 note', 40], [true, -18, 3]),
  'Clear Vocals': p([-8, -5, -2, -1, 0, 1, 3, 4, 3, 2], [true, 'Plate', 22, 1.6], [false, '1/8 note', 25], [true, -22, 4]),
  'Dub Echo': p([3, 5, 3, 0, -1, -1, 0, -1, -3, -5], [true, 'Hall', 20, 2], [true, '1/8 dotted', 55], [true, -16, 1]),
  'Phone Speaker': p([-12, -9, 2, 5, 4, 2, 1, 1, 0, 0], [false, 'Room', 10, 0.6], [false, '1/4 note', 20], [true, -26, 6], true),
}
export const DEFAULT_FX: Fx = { on: false, preset: 'Warm Bass', ...FX_PRESETS['Warm Bass'] }

interface Graph {
  input: GainNode; eq: BiquadFilterNode[]; comp: DynamicsCompressorNode; makeup: GainNode; send: GainNode; out: GainNode
  delay: DelayNode; feedback: GainNode; wetDelay: GainNode; verb: ConvolverNode; wetVerb: GainNode; limit: DynamicsCompressorNode; end: GainNode
  left: AnalyserNode; right: AnalyserNode
}
let g: Graph | null = null
let now: Fx = DEFAULT_FX, tempo = 100, shape = '', room = '', main = 1

export function impulse(c: BaseAudioContext, space: Space, decay: number) {
  const n = Math.max(1, Math.round(c.sampleRate * Math.min(6, decay * 1.1))), b = c.createBuffer(2, n, c.sampleRate)
  const dull = { Room: 0.35, Hall: 0.6, Plate: 0.15 }[space], wait = Math.round({ Room: 0.004, Hall: 0.022, Plate: 0 }[space] * c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let low = 0
    for (let i = wait; i < n; i++) { const t = (i - wait) / c.sampleRate; low += (1 - dull) * (Math.random() * 2 - 1 - low); d[i] = low * Math.exp((-6.9 * t) / decay) }
  }
  return b
}

/** Where every player in the app sends its sound. */
export function output(): AudioNode {
  const c = audio()
  if (!g) {
    const gain = () => c.createGain()
    const split = c.createChannelSplitter(2), left = c.createAnalyser(), right = c.createAnalyser()
    left.fftSize = right.fftSize = 1024
    g = {
      input: gain(), eq: BANDS.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = i === 0 ? 45 : i === 9 ? 12000 : f; b.Q.value = 1.1; return b }),
      comp: c.createDynamicsCompressor(), makeup: gain(), send: gain(), out: gain(), delay: c.createDelay(4), feedback: gain(), wetDelay: gain(), verb: c.createConvolver(), wetVerb: gain(), limit: c.createDynamicsCompressor(), end: gain(), left, right,
    }
    g.input.channelCount = 2; g.input.channelCountMode = 'explicit'
    g.eq.forEach((b, i) => { if (i) g!.eq[i - 1].connect(b) })
    g.comp.ratio.value = 4; g.comp.attack.value = 0.005; g.comp.release.value = 0.15
    g.limit.threshold.value = -2; g.limit.ratio.value = 20; g.limit.knee.value = 0; g.limit.attack.value = 0.001; g.limit.release.value = 0.08
    g.comp.connect(g.makeup); g.delay.connect(g.feedback).connect(g.delay); g.delay.connect(g.wetDelay).connect(g.out); g.verb.connect(g.wetVerb).connect(g.out)
    g.send.connect(g.out)
    g.end.connect(c.destination); g.end.connect(split); split.connect(left, 0); split.connect(right, 1)
    shape = room = ''
    g.end.gain.value = main
    setFx(now, tempo)
  }
  return g.input
}

/** The mixer's main fader, in percent. */
export function setMain(percent: number) {
  main = percent / 100
  if (g) g.end.gain.setTargetAtTime(main, audio().currentTime, 0.02)
}

/** Uses new settings at once if sound is running, or keeps them for when it starts. */
export function setFx(fx: Fx, bpm: number) {
  now = fx; tempo = bpm
  if (!g) return
  const c = audio(), t = c.currentTime, to = (a: AudioParam, v: number) => a.setTargetAtTime(v, t, 0.02)
  fx.eq.forEach((v, i) => to(g!.eq[i].gain, v))
  to(g.comp.threshold, fx.comp.threshold); to(g.makeup.gain, 10 ** (fx.comp.gain / 20))
  to(g.delay.delayTime, Math.min(3.9, (60 / bpm) * NOTE_LENGTHS[fx.delay.note])); to(g.feedback.gain, Math.min(0.9, fx.delay.feedback / 100)); to(g.wetDelay.gain, 0.35)
  to(g.wetVerb.gain, (fx.reverb.mix / 100) * 1.4)
  const r = `${fx.reverb.space} ${fx.reverb.decay}`
  if (fx.on && fx.reverb.on && r !== room) { g.verb.buffer = impulse(c, fx.reverb.space, fx.reverb.decay); room = r }
  // Parts that are switched off are taken out of the path completely.
  const s = [fx.on, fx.comp.on, fx.delay.on, fx.reverb.on, fx.limiter].join()
  if (s === shape) return
  shape = s
  for (const n of [g.input, g.eq[9], g.makeup, g.out, g.limit]) n.disconnect()
  g.send.disconnect(); g.send.connect(g.out)
  if (!fx.on) { g.input.connect(g.end); return }
  g.input.connect(g.eq[0])
  if (fx.comp.on) { g.eq[9].connect(g.comp); g.makeup.connect(g.send) } else g.eq[9].connect(g.send)
  if (fx.delay.on) g.send.connect(g.delay)
  if (fx.reverb.on) g.send.connect(g.verb)
  if (fx.limiter) g.out.connect(g.limit).connect(g.end); else g.out.connect(g.end)
}

const buf = new Float32Array(1024)
const db = (a: AnalyserNode) => { a.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); return m > 0 ? 20 * Math.log10(m) : -100 }
/** Levels in dB for the meters. */
export const meters = () => (g ? { left: db(g.left), right: db(g.right), cut: now.on && now.comp.on ? g.comp.reduction : 0 } : { left: -100, right: -100, cut: 0 })
