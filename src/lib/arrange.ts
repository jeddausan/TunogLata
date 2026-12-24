/** Turns detected chords with times into bars for a backing track. */
import type { Segment } from './harmony'

/** Beats per minute from the pulse of the recording, favouring everyday tempos. */
export function findTempo(x: Float32Array, rate: number): number {
  const hop = 256, n = Math.floor(x.length / hop), fps = rate / hop
  const env = new Float32Array(n)
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * hop + 1; i < (f + 1) * hop; i++) s += (x[i] - x[i - 1]) ** 2; env[f] = Math.log1p(1000 * Math.sqrt(s / hop)) }
  const flux = new Float32Array(n)
  let mean = 0
  for (let f = 1; f < n; f++) { flux[f] = Math.max(0, env[f] - env[f - 1]); mean += flux[f] / n }
  for (let f = 0; f < n; f++) flux[f] -= mean
  // At most the middle two minutes: enough to hear the pulse, quick on a phone.
  const span = Math.min(n, Math.round(120 * fps)), from = (n - span) >> 1
  const ac = (lag: number) => { let s = 0; for (let i = from; i + lag < from + span; i++) s += flux[i] * flux[i + lag]; return s / Math.max(1, span - lag) }
  const top = Math.ceil((60 / 55) * fps) * 4 + 4, r = new Float32Array(top + 2)
  for (let l = 1; l <= top + 1; l++) r[l] = ac(l)
  const at = (l: number) => { const i = Math.floor(l), t = l - i; return (r[i] ?? 0) * (1 - t) + (r[i + 1] ?? 0) * t }
  let best = 100, score = -Infinity
  for (let bpm = 60; bpm <= 180; bpm += 0.5) {
    const l = (60 / bpm) * fps
    const s = (at(l) + 0.7 * at(2 * l) + 0.5 * at(3 * l) + 0.7 * at(4 * l)) * Math.exp(-0.5 * (Math.log2(bpm / 105) / 0.7) ** 2)
    if (s > score) { score = s; best = bpm }
  }
  return Math.round(best)
}

/** Chords laid out in 4/4 bars. Each change is counted from the one before, so small tempo drift never adds up. */
export function toBars(segments: Segment[], bpm: number, name: (chord: number) => string): string {
  const beat = 60 / bpm
  const runs: { chord: number; len: number }[] = []
  for (const s of segments) {
    const len = s.end - s.start, last = runs[runs.length - 1]
    // Blips and silent gaps belong to the chord before them.
    if (s.chord < 0 || len < beat * 0.75) { if (last) last.len += len; continue }
    if (last?.chord === s.chord) last.len += len
    else runs.push({ chord: s.chord, len })
  }
  const halves: number[] = []
  for (const r of runs) {
    const h = r.len / (beat * 2), whole = Math.round(h / 2) * 2
    const n = whole > 0 && Math.abs(h - whole) < 0.6 ? whole : Math.max(1, Math.round(h))
    for (let i = 0; i < n; i++) halves.push(r.chord)
  }
  if (halves.length % 2) halves.push(halves[halves.length - 1])
  const bars: string[] = []
  for (let i = 0; i < halves.length; i += 2) bars.push(halves[i] === halves[i + 1] ? name(halves[i]) : `${name(halves[i])} ${name(halves[i + 1])}`)
  const rows: string[] = []
  for (let i = 0; i < bars.length; i += 4) rows.push(`| ${bars.slice(i, i + 4).join(' | ')} |`)
  return rows.join('\n')
}
