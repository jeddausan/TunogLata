/** Finds which notes were played, and when, in a recording of one bass line. */
import { detectPitch } from './pitch'
import { freqToMidi } from './music'

export interface Heard { midi: number; start: number; end: number }

const HOP = 0.005
const WINDOW = 4096

/** Loudness changes of the low part of the sound only, so hi-hats and clicks do not count as notes. */
function attacks(x: Float32Array, rate: number): number[] {
  const step = Math.max(1, Math.round(rate / 3000)), n = Math.floor(x.length / step), r = rate / step
  const low = new Float32Array(n)
  // Two averaging passes keep out nearly everything above about 1 kHz.
  let a = 0, b = 0
  const k = 1 - Math.exp((-2 * Math.PI * 700) / rate)
  for (let i = 0; i < n * step; i++) { a += k * (x[i] - a); b += k * (a - b); if (i % step === step - 1) low[(i / step) | 0] = b }
  const hop = HOP * r, half = 0.0125 * r, frames = Math.floor(n / hop)
  const env = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let s = 0, c = 0
    for (let i = Math.max(1, Math.round(f * hop - half)); i < Math.min(n, f * hop + half); i++) { const d = low[i] - low[i - 1]; s += d * d; c++ }
    env[f] = Math.sqrt(s / Math.max(1, c))
  }
  let top = 0
  for (const v of env) top = Math.max(top, v)
  const floor = top * 0.03 + 1e-6
  const rise = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    // Compare with the loudest moment 25 to 60 ms earlier: a fresh pluck beats it, a ringing note does not.
    let before = 0
    for (let j = 5; j <= 12; j++) if (f - j >= 0) before = Math.max(before, env[f - j])
    rise[f] = env[f] > floor ? Math.log((env[f] + floor) / (before + floor)) : 0
  }
  const out: number[] = []
  for (let f = 1; f < frames - 1; f++) {
    if (rise[f] < 0.45) continue
    let g = f
    while (g + 1 < frames && rise[g + 1] >= 0.45) g++
    let peak = f
    for (let j = f; j <= g; j++) if (rise[j] > rise[peak]) peak = j
    // The attack starts where the climb began.
    let s = peak
    while (s > 0 && rise[s - 1] > rise[peak] * 0.3 && rise[s - 1] < rise[s]) s--
    const t = s * HOP
    if (!out.length || t - out[out.length - 1] > 0.07) out.push(t)
    f = g + 1
  }
  return out
}

const median = (v: number[]) => [...v].sort((p, q) => p - q)[v.length >> 1]

/** Notes in order, with start and end in seconds from the start of `x`. */
export function findNotes(x: Float32Array, rate: number, a4 = 440): Heard[] {
  const hop = Math.round(rate * 0.02)
  const pitch: { t: number; m: number }[] = []
  let loud = 0
  for (let i = 0; i < x.length; i += 7) loud = Math.max(loud, Math.abs(x[i]))
  if (loud < 0.004) return []
  for (let i = 0; i + WINDOW <= x.length; i += hop) {
    const p = detectPitch(x.subarray(i, i + WINDOW), rate, Math.max(0.0015, loud * 0.012))
    if (p && p.freq > 28 && p.freq < 700) pitch.push({ t: (i + WINDOW / 2) / rate, m: freqToMidi(p.freq, a4) })
  }
  const starts = attacks(x, rate)
  const total = x.length / rate
  // Hammer-ons and slides change pitch with no fresh pluck: add a start where the pitch settles on a new note.
  for (let i = 3; i + 3 < pitch.length; i++) {
    const was = median(pitch.slice(i - 3, i).map(p => p.m)), now = pitch.slice(i, i + 4).map(p => p.m)
    if (pitch[i + 3].t - pitch[i - 3].t > 0.24) continue
    if (Math.abs(median(now) - was) > 0.7 && now.every(m => Math.abs(m - median(now)) < 0.35) && !starts.some(s => pitch[i].t - s > -0.09 && pitch[i].t - s < 0.13)) {
      // The change lies midway between the last reading of the old note and the first of the new one.
      let j = i - 1
      while (j > i - 4 && j > 0 && Math.abs(pitch[j].m - was) > 0.5) j--
      starts.push((pitch[j].t + pitch[i].t) / 2)
    }
  }
  starts.sort((p, q) => p - q)
  const out: Heard[] = []
  starts.forEach((s, i) => {
    const next = starts[i + 1] ?? total
    // The pitch window is 85 ms long, so skip readings that still hold part of the note before.
    let inside = pitch.filter(p => p.t >= s + 0.045 && p.t <= next - 0.02)
    if (inside.length < 2) inside = pitch.filter(p => p.t >= s + 0.02 && p.t <= next + 0.01)
    if (!inside.length) return
    const m = Math.round(median(inside.map(p => p.m)))
    const agree = inside.filter(p => Math.abs(p.m - m) < 0.8)
    if (agree.length < Math.min(2, inside.length) || next - s < 0.06) return
    out.push({ midi: m, start: s, end: Math.min(next, agree[agree.length - 1].t + 0.04) })
  })
  return out
}

/** Best place on the neck for each note: small hand movements, low positions and open strings first. */
export function placeOnNeck(midis: number[], tuning: number[], maxFret = 20): ([number, number] | null)[] {
  type Spot = { s: number; f: number; cost: number; hand: number; from: number }
  const rows: Spot[][] = []
  for (const m of midis) {
    const spots = tuning.map((o, s) => ({ s, f: m - o })).filter(p => p.f >= 0 && p.f <= maxFret)
    const prev = [...rows].reverse().find(r => r.length)
    rows.push(spots.map(p => {
      const own = p.f > 12 ? (p.f - 12) * 0.6 : p.f * 0.12
      if (!prev) return { ...p, cost: own, hand: p.f || 1, from: -1 }
      let best = Infinity, from = 0
      prev.forEach((q, i) => {
        // The hand covers four frets; only reaching beyond that costs anything.
        const move = p.f === 0 ? 0 : Math.max(0, p.f - (q.hand + 3), q.hand - p.f)
        const c = q.cost + move + Math.abs(p.s - q.s) * 0.15
        if (c < best) { best = c; from = i }
      })
      const h = prev[from].hand
      return { ...p, cost: best + own, hand: p.f === 0 ? h : p.f < h ? p.f : p.f > h + 3 ? p.f - 3 : h, from }
    }))
  }
  const out: ([number, number] | null)[] = midis.map(() => null)
  let pick = -1
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!rows[i].length) continue
    if (pick < 0) rows[i].forEach((p, k) => { if (pick < 0 || p.cost < rows[i][pick].cost) pick = k })
    out[i] = [rows[i][pick].s, rows[i][pick].f]
    pick = rows[i][pick].from
  }
  return out
}

/** Puts notes on a grid of `perBar` steps. Two notes on one step keep the longer one. */
export function toGrid(notes: Heard[], bpm: number, perBar: 8 | 16, origin: number): (Heard | null)[] {
  const step = 240 / bpm / perBar
  const grid: (Heard | null)[] = []
  for (const n of notes) {
    const i = Math.round((n.start - origin) / step)
    if (i < 0) continue
    while (grid.length <= i) grid.push(null)
    if (!grid[i] || n.end - n.start > grid[i]!.end - grid[i]!.start) grid[i] = n
  }
  while (grid.length % perBar) grid.push(null)
  return grid
}

// ---- Scoring ----

export type Mark = 'right' | 'early' | 'late' | 'wrong' | 'missed'
export interface Want { time: number; midi: number }
export interface Judged { mark: Mark; ms: number }

/** On time means within this many seconds: about a 32nd note at 110 bpm. */
export const ON_TIME = 0.065

/**
 * Compares what was heard with what was written. `delay` is how long sound takes to go out of the
 * speaker and back into the app. Pitch counts by note name, since phone mics can miss an octave.
 */
export function judge(want: Want[], heard: Heard[], delay: number): Judged[] {
  const used = new Set<number>()
  const out: Judged[] = want.map(() => ({ mark: 'missed', ms: 0 }))
  const gap = Math.min(0.3, ...want.slice(1).map((w, i) => (w.time - want[i].time) * 0.6))
  const same = (a: number, b: number) => (a - b) % 12 === 0
  // Correct notes claim their place first, then leftover notes count as wrong ones.
  for (const right of [true, false]) want.forEach((w, i) => {
    if (out[i].mark !== 'missed') return
    let best = -1
    heard.forEach((h, k) => {
      if (used.has(k) || same(h.midi, w.midi) !== right) return
      const d = Math.abs(h.start - delay - w.time)
      if (d <= gap && (best < 0 || d < Math.abs(heard[best].start - delay - w.time))) best = k
    })
    if (best < 0) return
    used.add(best)
    const d = heard[best].start - delay - w.time
    out[i] = { mark: !right ? 'wrong' : d < -ON_TIME ? 'early' : d > ON_TIME ? 'late' : 'right', ms: Math.round(d * 1000) }
  })
  return out
}

/** Full marks for right notes on time, half for right notes off time. */
export const percent = (j: Judged[]) => (j.length ? Math.round((100 * j.reduce((s, x) => s + (x.mark === 'right' ? 1 : x.mark === 'early' || x.mark === 'late' ? 0.5 : 0), 0)) / j.length) : 0)

/** Uneven gaps between test clicks, so only the true delay lines them all up. */
export const TEST_CLICKS = [0, 0.4, 0.95, 1.4, 2.1, 2.5]

/** Seconds between each click being scheduled and being heard, or null if the clicks were not heard. */
export function measureDelay(x: Float32Array, rate: number, clicks: number[]): number | null {
  const hop = Math.round(rate * 0.002), n = Math.floor(x.length / hop)
  const env = new Float32Array(n)
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * hop + 1; i < (f + 1) * hop; i++) s += (x[i] - x[i - 1]) ** 2; env[f] = Math.sqrt(s / hop) }
  const rise = env.map((v, i) => Math.max(0, v - Math.max(env[i - 3] ?? 0, env[i - 6] ?? 0, env[i - 10] ?? 0)))
  const cap = [...rise].sort((a, b) => b - a)[clicks.length * 2] || 0
  let best = 0, at = -1, sum = 0, count = 0
  for (let lag = 0; lag < 0.7 / 0.002; lag++) {
    let s = 0
    for (const c of clicks) { const i = Math.round((c * rate) / hop) + lag; s += Math.min(cap, Math.max(rise[i - 1] ?? 0, rise[i] ?? 0, rise[i + 1] ?? 0)) }
    sum += s; count++
    if (s > best) { best = s; at = lag }
  }
  return at < 0 || best < cap * clicks.length * 0.6 || best < (sum / count) * 4 ? null : at * 0.002
}
