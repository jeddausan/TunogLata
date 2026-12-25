/** Editing a recorded track. Times are in seconds from the start of the project; a track is one channel that begins at `start`. */
export interface Clip { start: number; x: Float32Array }

/** A few milliseconds of fade at each new edge, so there is no click. */
const SOFT = 0.004
const span = (c: Clip, from: number, to: number, rate: number) => {
  const at = (s: number) => Math.max(0, Math.min(c.x.length, Math.round((s - c.start) * rate)))
  return [at(from), at(to)]
}
function change(c: Clip, from: number, to: number, rate: number, gain: (i: number, n: number) => number): Clip {
  const [a, z] = span(c, from, to, rate), x = c.x.slice()
  for (let i = a; i < z; i++) x[i] *= gain(i - a, z - a)
  return { start: c.start, x }
}

/** Only the part between `from` and `to`, or null if the track has nothing there. */
export function keep(c: Clip, from: number, to: number, rate: number): Clip | null {
  const [a, z] = span(c, from, to, rate)
  if (z - a < 2) return null
  const x = c.x.slice(a, z), n = Math.min(x.length >> 1, Math.round(rate * SOFT))
  for (let i = 0; i < n; i++) { if (a > 0) x[i] *= i / n; if (z < c.x.length) x[x.length - 1 - i] *= i / n }
  return { start: c.start + a / rate, x }
}
export const silence = (c: Clip, from: number, to: number, rate: number) => {
  const n = Math.max(1, Math.round(rate * SOFT))
  return change(c, from, to, rate, (i, len) => Math.max(0, 1 - Math.min(i, len - 1 - i) / n))
}
export const fadeIn = (c: Clip, from: number, to: number, rate: number) => change(c, from, to, rate, (i, n) => i / n)
export const fadeOut = (c: Clip, from: number, to: number, rate: number) => change(c, from, to, rate, (i, n) => 1 - i / n)
/** Half as loud again or two thirds, never past full level. */
export function gain(c: Clip, from: number, to: number, rate: number, by: number): Clip {
  const out = change(c, from, to, rate, () => by)
  for (let i = 0; i < out.x.length; i++) out.x[i] = Math.max(-1, Math.min(1, out.x[i]))
  return out
}

/** Raises or lowers every channel by the same amount, so left and right keep their balance. */
export function level(chans: Float32Array[]): Float32Array[] {
  let peak = 0
  for (const x of chans) for (const v of x) peak = Math.max(peak, Math.abs(v))
  if (peak < 0.005) return chans
  const g = Math.min(8, 0.89 / peak)
  return chans.map(x => x.map(v => v * g))
}

/** Turns down what is quieter than the background noise, such as hiss and hum between notes. */
export function gate(c: Clip, from: number, to: number, rate: number): Clip {
  const size = Math.max(1, Math.round(rate * 0.01)), [a, z] = span(c, from, to, rate), x = c.x.slice()
  const loudest: number[] = []
  for (let i = a; i < z; i += size) { let m = 0; for (let k = i; k < Math.min(z, i + size); k++) m = Math.max(m, Math.abs(x[k])); loudest.push(m) }
  const top = loudest.reduce((m, v) => Math.max(m, v), 0), floor = [...loudest].sort((p, q) => p - q)[loudest.length >> 3] ?? 0
  // Above the noise, but never so high that quiet playing is taken for it.
  const limit = Math.min(floor * 3, top * 0.1)
  let g = 1
  for (let j = 0; j < loudest.length; j++) {
    // Open one step early and close slowly, so notes keep their start and their ring.
    const want = Math.max(loudest[j], loudest[j + 1] ?? 0) > limit ? 1 : 0.08
    const next = want > g ? want : g + (want - g) * 0.15
    for (let k = a + j * size, i = 0; i < size && k < z; k++, i++) x[k] *= g + (next - g) * (i / size)
    g = next
  }
  return { start: c.start, x }
}

/** Compressor settings for a strength from 0 (off) to 100. */
export const squeeze = (amount: number) => ({ threshold: -0.4 * amount, ratio: 1 + 0.07 * amount })

/** Starting points for one kind of sound. Each sets every control, so choosing another replaces it. */
export const SOUNDS = {
  Original: { bass: 0, mid: 0, treble: 0, lowcut: false, comp: 0, reverb: 0, echo: 0 },
  Vocals: { bass: -2, mid: 1, treble: 3, lowcut: true, comp: 45, reverb: 25, echo: 0 },
  Bass: { bass: 4, mid: -1, treble: -2, lowcut: false, comp: 50, reverb: 0, echo: 0 },
  'Acoustic guitar': { bass: -2, mid: -2, treble: 3, lowcut: true, comp: 30, reverb: 20, echo: 0 },
  'Electric guitar': { bass: 0, mid: 3, treble: 1, lowcut: true, comp: 30, reverb: 15, echo: 15 },
  Drums: { bass: 3, mid: -2, treble: 2, lowcut: false, comp: 35, reverb: 10, echo: 0 },
}

/** How loud a track is while it plays: the average of its louder tenths of a second, leaving out the gaps. */
export function presence(x: Float32Array, rate: number): number {
  const size = Math.max(1, Math.round(rate / 10)), parts: number[] = []
  for (let i = 0; i < x.length; i += size) { let sum = 0, n = 0; for (let k = i; k < Math.min(x.length, i + size); k++) { sum += x[k] * x[k]; n++ } parts.push(Math.sqrt(sum / n)) }
  const top = parts.reduce((m, v) => Math.max(m, v), 0), played = parts.filter(v => v > Math.max(0.003, top * 0.1))
  return played.length ? played.reduce((a, b) => a + b, 0) / played.length : 0
}
/** Brings a redone part to the loudness of what it replaces, or of the whole take if that part was silent. `at` is where it goes in `old`, in samples. */
export function matched(old: Float32Array, take: Float32Array, at: number, rate: number): Float32Array {
  const mine = presence(take, rate), want = presence(old.subarray(Math.max(0, at), Math.max(0, at + take.length)), rate) || presence(old, rate)
  if (!mine || !want) return take
  let peak = 0
  for (const v of take) peak = Math.max(peak, Math.abs(v))
  const g = Math.min(8, want / mine, 0.99 / peak)
  return take.map(v => v * g)
}
/** Track volumes that make every track about as loud as the others. A silent track is left alone. */
export function evened(levels: number[]): number[] {
  const heard = levels.filter(l => l > 0), quietest = Math.min(...heard)
  return levels.map(l => (l > 0 ? Math.max(0.1, 0.8 * quietest / l) : 0.8))
}
/** Makes a whole mix louder, rounding off the peaks so that nothing clips. */
export function loudMix(chans: Float32Array[], rate: number): Float32Array[] {
  const now = Math.max(...chans.map(x => presence(x, rate)))
  if (!now) return chans
  const g = Math.min(16, 0.16 / now), knee = 0.7, room = 0.19
  return chans.map(x => x.map(v => { const a = Math.abs(v * g); return Math.sign(v) * (a <= knee ? a : knee + room * Math.tanh((a - knee) / room)) }))
}
