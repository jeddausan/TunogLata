/**
 * YIN pitch detection, tuned for bass: a coarse search on a down-sampled signal finds the period
 * cheaply, then a fine search at full rate gives accuracy well under one cent.
 */
export const MIN_FREQ = 25
export const MAX_FREQ = 1000
const DECIMATE = 4
const THRESHOLD = 0.15
const REJECT = 0.3

export interface Pitch { freq: number; clarity: number }

function parabola(a: number, b: number, c: number) {
  const d = a - 2 * b + c
  return d === 0 ? 0 : (a - c) / (2 * d)
}

export function rms(buf: Float32Array) {
  let s = 0
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
  return Math.sqrt(s / buf.length)
}

export function detectPitch(buf: Float32Array, sampleRate: number, minLevel = 0.002): Pitch | null {
  if (rms(buf) < minLevel) return null

  const n = Math.floor(buf.length / DECIMATE)
  const low = new Float32Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = 0; k < DECIMATE; k++) s += buf[i * DECIMATE + k]
    low[i] = s / DECIMATE
    mean += low[i]
  }
  mean /= n
  for (let i = 0; i < n; i++) low[i] -= mean

  const lowRate = sampleRate / DECIMATE
  const maxLag = Math.min(Math.ceil(lowRate / MIN_FREQ), Math.floor(n / 2))
  const minLag = Math.max(2, Math.floor(lowRate / MAX_FREQ))
  const win = n - maxLag - 1
  const d = new Float32Array(maxLag + 2)
  d[0] = 1
  let sum = 0
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let s = 0
    for (let i = 0; i < win; i++) { const x = low[i] - low[i + lag]; s += x * x }
    sum += s
    d[lag] = sum > 0 ? (s * lag) / sum : 1
  }

  let lag = -1
  for (let t = minLag; t <= maxLag; t++) {
    if (d[t] < THRESHOLD) {
      while (t < maxLag && d[t + 1] < d[t]) t++
      lag = t
      break
    }
  }
  if (lag < 0) {
    lag = minLag
    for (let t = minLag; t <= maxLag; t++) if (d[t] < d[lag]) lag = t
    if (d[lag] > REJECT) return null
  }
  const clarity = 1 - d[lag]
  const coarse = (lag + (lag > 1 && lag <= maxLag ? parabola(d[lag - 1], d[lag], d[lag + 1]) : 0)) * DECIMATE

  // Fine search around the coarse period at full sample rate.
  const from = Math.max(2, Math.floor(coarse - DECIMATE))
  const to = Math.ceil(coarse + DECIMATE)
  const fineWin = buf.length - to - 2
  const diff = (t: number) => {
    let s = 0
    for (let i = 0; i < fineWin; i++) { const x = buf[i] - buf[i + t]; s += x * x }
    return s
  }
  const scores: number[] = []
  for (let t = from - 1; t <= to + 1; t++) scores.push(diff(t))
  let best = 1
  for (let i = 1; i < scores.length - 1; i++) if (scores[i] < scores[best]) best = i
  const period = from - 1 + best + parabola(scores[best - 1], scores[best], scores[best + 1])
  return { freq: sampleRate / period, clarity }
}

/** Steadies readings: median of recent values, restarted when the player moves to another note. */
export class Smoother {
  private hist: number[] = []
  private odd = 0
  constructor(private size = 7) {}
  push(freq: number): number {
    const mid = this.value()
    if (mid && Math.abs(12 * Math.log2(freq / mid)) > 0.8) {
      // Ignore a stray jump; accept it once it repeats.
      if (++this.odd < 3) return mid
      this.hist = []
    }
    this.odd = 0
    this.hist.push(freq)
    if (this.hist.length > this.size) this.hist.shift()
    return this.value()!
  }
  value(): number | null {
    if (!this.hist.length) return null
    const s = [...this.hist].sort((a, b) => a - b)
    return s[s.length >> 1]
  }
  reset() { this.hist = []; this.odd = 0 }
}
