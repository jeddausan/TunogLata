export type Level = 0 | 1 | 2 // off, normal, accent
export type SubId = 'none' | 'eighths' | 'triplets' | 'sixteenths'

export const SUBDIVISIONS: { id: SubId; name: string; offsets: number[] }[] = [
  { id: 'none', name: 'Off', offsets: [0] },
  { id: 'eighths', name: '2', offsets: [0, 1 / 2] },
  { id: 'triplets', name: '3', offsets: [0, 1 / 3, 2 / 3] },
  { id: 'sixteenths', name: '4', offsets: [0, 1 / 4, 1 / 2, 3 / 4] },
]

/** Places of the clicks inside a beat. Swing (0 to 1) delays the off-beats, up to a full triplet feel. */
export function clickOffsets(sub: SubId, swing: number) {
  const o = SUBDIVISIONS.find(s => s.id === sub)!.offsets
  if (sub === 'eighths') return [0, 1 / 2 + swing / 6]
  if (sub === 'sixteenths') return [0, 1 / 4 + swing / 12, 1 / 2, 3 / 4 + swing / 12]
  return o
}

export type SoundId = 'click' | 'wood' | 'cowbell' | 'digital'
export const SOUNDS: { id: SoundId; name: string }[] = [
  { id: 'click', name: 'Classic Click' }, { id: 'wood', name: 'Woodblock' }, { id: 'cowbell', name: 'Cowbell' }, { id: 'digital', name: 'Digital' },
]

export const METERS: { name: string; beats: Level[] }[] = [
  { name: '2/4', beats: [2, 1] },
  { name: '3/4', beats: [2, 1, 1] },
  { name: '4/4', beats: [2, 1, 1, 1] },
  { name: '5/4', beats: [2, 1, 1, 2, 1] },
  { name: '6/8', beats: [2, 1, 1, 2, 1, 1] },
  { name: '7/8', beats: [2, 1, 2, 1, 2, 1, 1] },
  { name: '9/8', beats: [2, 1, 1, 2, 1, 1, 2, 1, 1] },
  { name: '12/8', beats: [2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1] },
]

export const MIN_BPM = 20
export const MAX_BPM = 300
export const clampBpm = (n: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)))

export interface MetroConfig {
  bpm: number
  meter: string
  beats: Level[]
  sub: SubId
  swing: number
  sound: SoundId
  volume: number
  trainer: { on: boolean; step: number; everyBars: number; target: number }
  silent: { on: boolean; play: number; mute: number }
}

export const DEFAULT_METRO: MetroConfig = {
  bpm: 90, meter: '4/4', beats: [2, 1, 1, 1], sub: 'none', swing: 0, sound: 'click', volume: 0.8,
  trainer: { on: false, step: 5, everyBars: 4, target: 130 },
  silent: { on: false, play: 3, mute: 1 },
}

export interface Click { time: number; bar: number; beat: number; sub: number; level: Level; silent: boolean; bpm: number }

/** The beat a tempo light is on. It follows the metronome when that runs at the same tempo, so the two never disagree. */
export const beatName = (click: Click | null, bpm: number, ms: number) =>
  click && Math.round(click.bpm) === Math.round(bpm) ? `${click.bar}/${click.beat}` : String(Math.floor((ms * bpm) / 60000))

/** Trainer moves toward its target from either side and never passes it. */
export function trainedBpm(bpm: number, t: MetroConfig['trainer']) {
  if (bpm === t.target) return bpm
  return bpm < t.target ? Math.min(t.target, bpm + t.step) : Math.max(t.target, bpm - t.step)
}

export function isSilentBar(bar: number, s: MetroConfig['silent']) {
  return s.on && bar % (s.play + s.mute) >= s.play
}

/** Works out click times one beat at a time, so changes made while playing apply on the next beat. */
export class Sequencer {
  bar = 0
  beat = 0
  constructor(public next: number, private get: () => MetroConfig, private setBpm: (bpm: number) => void) {}

  advance(until: number): Click[] {
    const out: Click[] = []
    while (this.next < until) {
      let c = this.get()
      if (this.beat >= c.beats.length) { this.beat = 0; this.bar++ }
      if (this.beat === 0 && this.bar > 0 && c.trainer.on && this.bar % c.trainer.everyBars === 0) {
        const bpm = trainedBpm(c.bpm, c.trainer)
        if (bpm !== c.bpm) { this.setBpm(bpm); c = { ...c, bpm } }
      }
      const len = 60 / c.bpm
      const silent = isSilentBar(this.bar, c.silent)
      clickOffsets(c.sub, c.swing).forEach((o, sub) =>
        out.push({ time: this.next + o * len, bar: this.bar, beat: this.beat, sub, level: c.beats[this.beat], silent, bpm: c.bpm }))
      this.next += len
      this.beat++
    }
    return out
  }
}

/** Seconds to move my next click (beat `beat`, at `next`) so bars start when the leader's do. */
export function barShift(next: number, beat: number, beats: number, len: number, leadNext: number, leadBeat: number): number {
  const off = leadNext + (beat - leadBeat) * len - next, bar = beats * len
  return off - bar * Math.round(off / bar)
}

/** Tap tempo: averages recent taps and starts over after a three second pause. */
export class TapTempo {
  private taps: number[] = []
  tap(ms: number): number | null {
    if (this.taps.length && ms - this.taps[this.taps.length - 1] > 3000) this.taps = []
    this.taps.push(ms)
    if (this.taps.length > 6) this.taps.shift()
    if (this.taps.length < 2) return null
    return clampBpm(60000 * (this.taps.length - 1) / (this.taps[this.taps.length - 1] - this.taps[0]))
  }
}
