/** Key and chord detection from sound: spectrum, then note strengths (chroma), then best-fitting chord or key. */

const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

export interface Key { root: number; minor: boolean }
export interface KeyGuess extends Key { score: number }

export function usesFlats(k: Key | null) {
  if (!k) return true
  return (k.minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 8, 10]).includes(k.root)
}
export const spell = (pc: number, k: Key | null) => (usesFlats(k) ? FLATS : SHARPS)[((pc % 12) + 12) % 12]
/** Note name that suits a root and its scale, such as G♯ rather than A♭ in E major. */
export const spellIn = (pc: number, root: number, notes: number[]) => spell(pc, { root, minor: notes.includes(3) && !notes.includes(4) })
export const keyName = (k: Key) => `${spell(k.root, k)} ${k.minor ? 'minor' : 'major'}`
export const scaleOf = (k: Key) => (k.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map(i => (k.root + i) % 12)
export const relative = (k: Key): Key => ({ root: (k.root + (k.minor ? 3 : 9)) % 12, minor: !k.minor })

export const CHORD_TYPES = [
  { suffix: '', notes: [0, 4, 7], cost: 0 },
  { suffix: 'm', notes: [0, 3, 7], cost: 0 },
  { suffix: '7', notes: [0, 4, 7, 10], cost: 0 },
  { suffix: 'maj7', notes: [0, 4, 7, 11], cost: 0 },
  { suffix: 'm7', notes: [0, 3, 7, 10], cost: 0 },
  { suffix: 'sus4', notes: [0, 5, 7], cost: 0.035 },
  { suffix: 'dim', notes: [0, 3, 6], cost: 0.035 },
  { suffix: '5', notes: [0, 7], cost: 0.03 },
]
/** Chord number: root * types + type, or -1 for no chord. */
export const T = CHORD_TYPES.length
export const NO_CHORD = -1
export const chordName = (c: number, k: Key | null) => (c < 0 ? 'No chord' : spell(Math.floor(c / T), k) + CHORD_TYPES[c % T].suffix)
export const chordNotes = (c: number) => (c < 0 ? [] : CHORD_TYPES[c % T].notes.map(n => (Math.floor(c / T) + n) % 12))

/** The chords songs in this key use most, the most common first. A guess from the key alone, not the song's chart. */
export const likelyChords = (k: Key) => (k.minor ? [[0, 1], [8, 0], [3, 0], [10, 0], [5, 1], [7, 1], [7, 0]] : [[0, 0], [7, 0], [9, 1], [5, 0], [2, 1], [4, 1]]).map(([up, type]) => ((k.root + up) % 12) * T + type)
/** Whether a heard chord is this likely one, whatever was added to it: Am7 is still Am. */
export function fits(heard: number, likely: number) {
  if (heard < 0 || Math.floor(heard / T) !== Math.floor(likely / T)) return false
  const third = CHORD_TYPES[heard % T].notes.find(n => n === 3 || n === 4)
  return third === undefined || CHORD_TYPES[likely % T].notes.includes(third)
}
export const sameNotes = (a: Key, b: Key) => scaleOf(a).every(n => scaleOf(b).includes(n))

// ---- Spectrum ----

export class Spectrum {
  private re: Float64Array
  private im: Float64Array
  private window: Float64Array
  private cos: Float64Array
  private sin: Float64Array
  readonly mag: Float64Array
  constructor(readonly size: number) {
    this.re = new Float64Array(size)
    this.im = new Float64Array(size)
    this.window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
    this.cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size))
    this.sin = Float64Array.from({ length: size / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / size))
    this.mag = new Float64Array(size / 2)
  }
  run(x: Float32Array, start = 0) {
    const { size: n, re, im, cos, sin } = this
    for (let i = 0, j = 0; i < n; i++) {
      re[j] = (x[start + i] ?? 0) * this.window[i]
      im[j] = 0
      let bit = n >> 1
      for (; j & bit; bit >>= 1) j ^= bit
      j ^= bit
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len
      for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half, c = cos[k * step], s = sin[k * step]
        const tr = re[b] * c + im[b] * s, ti = im[b] * c - re[b] * s
        re[b] = re[a] - tr; im[b] = im[a] - ti
        re[a] += tr; im[a] += ti
      }
    }
    for (let i = 0; i < n / 2; i++) this.mag[i] = Math.hypot(re[i], im[i]) / (n / 4)
    return this.mag
  }
}

// ---- Note strengths ----

export interface Peak { midi: number; amp: number }

/** Spectral peaks between a low bass E and about 2 kHz, as fractional MIDI notes. */
export function peaks(mag: Float64Array, size: number, rate: number): Peak[] {
  const out: Peak[] = []
  const lo = Math.max(2, Math.floor((38 * size) / rate)), hi = Math.min(mag.length - 2, Math.ceil((2100 * size) / rate))
  let top = 0
  for (let i = lo; i <= hi; i++) top = Math.max(top, mag[i])
  if (top < 2e-4) return out
  for (let i = lo; i <= hi; i++) {
    if (mag[i] < top * 0.01 || mag[i] <= mag[i - 1] || mag[i] < mag[i + 1]) continue
    const a = Math.log(mag[i - 1] + 1e-12), b = Math.log(mag[i]), c = Math.log(mag[i + 1] + 1e-12)
    const f = ((i + (a - c) / (2 * (a - 2 * b + c))) * rate) / size
    out.push({ midi: 69 + 12 * Math.log2(f / 440), amp: Math.sqrt(mag[i] / top) })
  }
  return out
}

/** How far a recording is from A 440, in semitones (-0.5 to 0.5). */
export function tuningOffset(frames: Peak[][]) {
  let x = 0, y = 0
  for (const f of frames) for (const p of f) {
    if (p.midi < 50) continue
    x += p.amp * Math.cos(2 * Math.PI * p.midi); y += p.amp * Math.sin(2 * Math.PI * p.midi)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}

export interface Chroma { all: Float64Array; bass: Float64Array }

export function chroma(ps: Peak[], offset = 0): Chroma {
  const all = new Float64Array(12), bass = new Float64Array(12)
  for (const p of ps) {
    const m = p.midi - offset, n = Math.round(m), pc = ((n % 12) + 12) % 12
    const near = Math.exp(-(((m - n) / 0.25) ** 2))
    all[pc] += p.amp * near * (n < 45 ? 0.6 : 1)
    if (n < 53) bass[pc] += p.amp * near
  }
  return { all, bass }
}

function unit(v: Float64Array) {
  const n = Math.hypot(...v)
  return n > 0 ? v.map(x => x / n) : v
}

// ---- Chords ----

// Each chord note also brings its own overtones: a fifth and a major third above, quieter.
const TEMPLATES = Array.from({ length: 12 * T }, (_, c) => {
  const v = new Float64Array(12), root = Math.floor(c / T)
  CHORD_TYPES[c % T].notes.forEach(i => { v[(root + i) % 12] += 1; v[(root + i + 7) % 12] += 0.18; v[(root + i + 4) % 12] += 0.07 })
  return unit(v)
})
const FLAT_SCORE = 0.7

/** Fit of every chord; the last entry is "no chord". */
export function chordScores(ch: Chroma): Float64Array {
  const out = new Float64Array(12 * T + 1)
  const all = unit(ch.all)
  let bassTop = 0
  for (const x of ch.bass) bassTop = Math.max(bassTop, x)
  let any = 0
  for (const x of ch.all) any += x
  if (any === 0) { out[12 * T] = 1; return out }
  for (let c = 0; c < 12 * T; c++) {
    let s = 0
    for (let i = 0; i < 12; i++) s += all[i] * TEMPLATES[c][i]
    out[c] = s - CHORD_TYPES[c % T].cost + (bassTop ? 0.08 * (ch.bass[Math.floor(c / T)] / bassTop) : 0)
  }
  out[12 * T] = FLAT_SCORE
  return out
}

export function bestChord(scores: Float64Array) {
  let b = 0
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[b]) b = i
  return b === 12 * T ? NO_CHORD : b
}

/** Best chord for each frame, preferring to stay on a chord over flickering between two. */
export function chordPath(scores: Float64Array[], stay = 0.35): number[] {
  if (!scores.length) return []
  const S = scores[0].length
  let cur = Float64Array.from(scores[0])
  const back: Int16Array[] = []
  for (let t = 1; t < scores.length; t++) {
    let top = 0
    for (let i = 1; i < S; i++) if (cur[i] > cur[top]) top = i
    const next = new Float64Array(S), from = new Int16Array(S)
    for (let i = 0; i < S; i++) {
      const jump = cur[top] - stay
      from[i] = cur[i] >= jump ? i : top
      next[i] = Math.max(cur[i], jump) + scores[t][i]
    }
    back.push(from); cur = next
  }
  let s = 0
  for (let i = 1; i < S; i++) if (cur[i] > cur[s]) s = i
  const path = [s]
  for (let t = back.length - 1; t >= 0; t--) path.push((s = back[t][s]))
  return path.reverse().map(x => (x === 12 * T ? NO_CHORD : x))
}

// ---- Key ----

// Temperley's key profiles: how much each step of the scale tends to be used.
const MAJOR = [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4]
const MINOR = [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4]

function correlate(a: ArrayLike<number>, b: number[], shift: number) {
  let ma = 0, mb = 0
  for (let i = 0; i < 12; i++) { ma += a[i] / 12; mb += b[i] / 12 }
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < 12; i++) { const x = a[(i + shift) % 12] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y }
  return aa ? ab / Math.sqrt(aa * bb) : 0
}

/**
 * Keys from most to least likely. `chords` (seconds spent on each chord) settles close calls:
 * a song leans on its home chord and on chords that belong to the key.
 */
export function rankKeys(total: ArrayLike<number>, chords?: Map<number, number>): KeyGuess[] {
  const time = chords ? [...chords].filter(([c]) => c >= 0).reduce((s, [, t]) => s + t, 0) : 0
  const out: KeyGuess[] = []
  for (let root = 0; root < 12; root++) for (const minor of [false, true]) {
    let score = correlate(total, minor ? MINOR : MAJOR, root)
    if (time) for (const [c, t] of chords!) {
      if (c < 0) continue
      const notes = chordNotes(c), scale = scaleOf({ root, minor })
      const isMinor = CHORD_TYPES[c % T].notes.includes(3), isMajor = CHORD_TYPES[c % T].notes.includes(4)
      // The major V chord belongs to minor keys too.
      const five = minor && notes[0] === (root + 7) % 12 && isMajor
      if (five || notes.every(n => scale.includes(n))) score += (0.35 * t) / time
      if (notes[0] === root && (minor ? isMinor : isMajor)) score += (0.4 * t) / time
    }
    out.push({ root, minor, score })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** The relative key uses the same notes, so it is always offered, then the runner-up. */
export function alternatives(rank: KeyGuess[]): Key[] {
  const same = (a: Key, b: Key) => a.root === b.root && a.minor === b.minor
  const rel = relative(rank[0])
  return [rel, rank.slice(1).find(k => !same(k, rel))!]
}

// ---- Whole recordings ----

export interface Segment { start: number; end: number; chord: number }
export interface Analysis { key: Key | null; others: Key[]; sure: boolean; segments: Segment[]; cents: number; duration: number }

export const FILE_RATE = 22050
const SIZE = 8192
const HOP = 2048

export async function analyse(x: Float32Array, rate: number, progress: (p: number) => void = () => {}, cancelled = () => false): Promise<Analysis | null> {
  const spec = new Spectrum(SIZE)
  // Pad so that the first frame is centred on the start of the song.
  const pad = new Float32Array(x.length + SIZE)
  pad.set(x, SIZE / 2)
  const frames: Peak[][] = []
  const count = Math.max(1, Math.ceil(x.length / HOP))
  let last = performance.now()
  for (let i = 0; i < count; i++) {
    frames.push(peaks(spec.run(pad, i * HOP), SIZE, rate))
    if (performance.now() - last > 40) {
      progress(i / count)
      await new Promise(r => setTimeout(r))
      if (cancelled()) return null
      last = performance.now()
    }
  }
  const offset = tuningOffset(frames)
  const chromas = frames.map(f => chroma(f, offset))
  const path = chordPath(chromas.map(chordScores))
  const sec = HOP / rate, duration = x.length / rate
  const segments: Segment[] = []
  path.forEach((chord, i) => {
    const prev = segments[segments.length - 1]
    if (prev?.chord === chord) prev.end = Math.min(duration, (i + 0.5) * sec)
    else {
      const start = i ? (i - 0.5) * sec : 0
      if (prev) prev.end = start
      segments.push({ start, end: Math.min(duration, (i + 0.5) * sec), chord })
    }
  })
  if (segments.length) segments[segments.length - 1].end = duration
  const total = new Float64Array(12)
  for (const c of chromas) { const u = unit(c.all); for (let i = 0; i < 12; i++) total[i] += u[i] }
  const time = new Map<number, number>()
  for (const s of segments) time.set(s.chord, (time.get(s.chord) ?? 0) + s.end - s.start)
  const heard = [...time].some(([c, t]) => c >= 0 && t > 0)
  const rank = rankKeys(total, time)
  return {
    key: heard ? rank[0] : null, others: heard ? alternatives(rank) : [], sure: rank[0].score - rank[1].score > 0.12,
    segments, cents: Math.round(offset * 100), duration,
  }
}

// ---- Live listening ----

/** Feeds on mic audio; gives a steady chord and a key that firms up as you play. */
export class LiveHarmony {
  private spec = new Spectrum(16384)
  private recent: Float64Array[] = []
  private total = new Float64Array(12)
  private time = new Map<number, number>()
  private heard = 0
  chord = NO_CHORD
  constructor(private offset = 0) {}
  push(x: Float32Array, rate: number, dt: number) {
    let level = 0
    for (let i = 0; i < x.length; i += 4) level += x[i] * x[i]
    if (Math.sqrt(level / (x.length / 4)) < 0.002) { this.recent = []; this.chord = NO_CHORD; return }
    const c = chroma(peaks(this.spec.run(x), this.spec.size, rate), this.offset)
    this.recent.push(chordScores(c))
    if (this.recent.length > 5) this.recent.shift()
    const sum = new Float64Array(12 * T + 1)
    for (const r of this.recent) for (let i = 0; i < sum.length; i++) sum[i] += r[i] / this.recent.length
    if (this.chord >= 0) sum[this.chord] += 0.02
    this.chord = bestChord(sum)
    const u = unit(c.all)
    for (let i = 0; i < 12; i++) this.total[i] += u[i] * dt
    this.time.set(this.chord, (this.time.get(this.chord) ?? 0) + dt)
    this.heard += dt
  }
  /** Null until there is enough to go on. */
  key(): KeyGuess[] | null { return this.heard < 4 ? null : rankKeys(this.total, this.time) }
}
