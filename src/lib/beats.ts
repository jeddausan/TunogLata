/** Finds the beats of a recording and mixes a click into it. */
import { findTempo } from './arrange'

/** `first` is the beat that starts a bar; every fourth one after it does too. */
export interface Grid { times: number[]; first: number; sure: boolean }

const HOP = 128
/** How much louder each moment is than the one before it. */
function onsets(x: Float32Array) {
  const n = Math.floor(x.length / HOP), all = new Float32Array(n), low = new Float32Array(n)
  let l = 0, pa = 0, pl = 0
  for (let f = 0; f < n; f++) {
    let a = 0, b = 0
    for (let i = f * HOP + (f ? 0 : 1); i < (f + 1) * HOP; i++) { a += (x[i] - x[i - 1]) ** 2; l += 0.035 * (x[i] - l); b += l * l }
    // A short average hides the wave itself, so a held low note does not look like many attacks.
    pa = 0.5 * pa + 0.5 * a; pl = 0.7 * pl + 0.3 * b
    all[f] = Math.log1p(1000 * Math.sqrt(pa / HOP)); low[f] = Math.log1p(100 * Math.sqrt(pl / HOP))
  }
  const rise = (e: Float32Array) => { const r = new Float32Array(n); for (let f = 2; f < n; f++) r[f] = Math.max(0, e[f] - e[f - 2]); return r }
  return { all: rise(all), low: rise(low) }
}

/** Follows the pulse through the song, so a band that speeds up or slows down a little stays with the click. */
export function findBeats(x: Float32Array, rate: number, changes: number[] = []): Grid {
  const fps = rate / HOP, period = (60 / findTempo(x, rate)) * fps, { all, low } = onsets(x), n = all.length
  let dev = 0
  for (const v of all) dev += v * v / Math.max(1, n)
  const norm = 1 / (Math.sqrt(dev) || 1), score = new Float32Array(n), back = new Int32Array(n).fill(-1)
  const lo = Math.round(period * 0.6), hi = Math.round(period * 1.6)
  const cost = Float32Array.from({ length: hi + 1 }, (_, d) => (d < lo ? 0 : -120 * Math.log(d / period) ** 2))
  for (let f = 0; f < n; f++) {
    let best = 0, from = -1
    for (let d = lo; d <= hi && d <= f; d++) { const s = score[f - d] + cost[d]; if (s > best) { best = s; from = f - d } }
    score[f] = all[f] * norm + best; back[f] = from
  }
  let end = Math.max(0, n - Math.ceil(period))
  for (let f = end; f < n; f++) if (score[f] > score[end]) end = f
  const at: number[] = []
  for (let f = end; f >= 0 && n > 0; f = back[f]) at.unshift(f)
  // Fill the quiet start and end too, so there is a click before the band comes in.
  while (at.length && at[0] - period > 0) at.unshift(at[0] - period)
  while (at.length && at[at.length - 1] + period < n) at.push(at[at.length - 1] + period)
  const times = at.map(f => Math.max(0, (f - 0.5) / fps))
  const peak = (e: Float32Array, f: number) => { let m = 0; for (let i = Math.max(0, Math.round(f) - 2); i <= Math.min(n - 1, Math.round(f) + 2); i++) m = Math.max(m, e[i]); return m }
  const bar = [0, 0, 0, 0], hits = [0, 0, 0, 0]
  at.forEach((f, i) => { bar[i % 4] += peak(low, f) })
  for (const t of changes) { let k = 0; times.forEach((b, i) => { if (Math.abs(b - t) < Math.abs(times[k] - t)) k = i }); if (times.length) hits[k % 4]++ }
  const most = Math.max(...bar) || 1, votes = changes.length || 1, total = bar.map((v, i) => v / most + (3 * hits[i]) / votes)
  let on = 0, mean = 0
  for (const f of at) on += peak(all, f) / Math.max(1, at.length)
  for (const v of all) mean += v / Math.max(1, n)
  return { times, first: total.indexOf(Math.max(...total)), sure: on > mean * 3 }
}

export const gridBpm = (g: Grid) => { const gaps = g.times.slice(1).map((t, i) => t - g.times[i]).sort((a, b) => a - b); return gaps.length ? Math.round(60 / gaps[gaps.length >> 1]) : 0 }
export const shiftBar = (g: Grid): Grid => ({ ...g, first: (g.first + 1) % 4 })
export const doubleTime = (g: Grid): Grid => ({ ...g, times: g.times.flatMap((t, i) => (i + 1 < g.times.length ? [t, (t + g.times[i + 1]) / 2] : [t])), first: (g.first * 2) % 4 })
export const halfTime = (g: Grid): Grid => ({ ...g, times: g.times.filter((_, i) => i % 2 === g.first % 2), first: (g.first >> 1) % 4 })
/** People tap a moment late or early, so a mark goes to the closest beat. */
export function snap(t: number, g: Grid | null): number {
  if (!g || !g.times.length) return t
  let b = g.times[0]
  for (const x of g.times) if (Math.abs(x - t) < Math.abs(b - t)) b = x
  return Math.abs(b - t) < 0.35 ? b : t
}

/** The click becomes part of the sound, so it can never drift from the song at any speed. */
export function mixClick(chans: Float32Array[], rate: number, g: Grid): Float32Array[] {
  const out = chans.map(c => { const y = new Float32Array(c.length); for (let i = 0; i < y.length; i++) y[i] = c[i] * 0.75; return y })
  const len = Math.round(rate * 0.05)
  const sound = (hz: number, vol: number) => Float32Array.from({ length: len }, (_, i) => vol * Math.sin((2 * Math.PI * hz * i) / rate) * Math.min(1, i / (rate * 0.0008)) * Math.exp(-i / (rate * 0.011)))
  const strong = sound(1760, 0.6), weak = sound(1175, 0.42)
  g.times.forEach((t, i) => {
    const s = i % 4 === g.first ? strong : weak, o = Math.round(t * rate)
    for (const y of out) for (let k = 0; k < len && o + k < y.length; k++) y[o + k] += s[k]
  })
  return out
}
