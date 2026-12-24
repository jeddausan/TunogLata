/** Band recording: takes travel in pieces and end up as one project. */
import { newId } from './store'
import type { Project } from './multi'

export const PART = 200_000
/** 10 minutes of one-channel 24-bit sound, even from a 96 kHz interface. */
export const MAX_PARTS = 900
export const LIMIT_SECS = 600

export interface Part { t: 'part'; id: string; i: number; n: number; data: Uint8Array }
export const split = (id: string, x: Uint8Array): Part[] => {
  const n = Math.max(1, Math.ceil(x.length / PART))
  return Array.from({ length: n }, (_, i) => ({ t: 'part', id, i, n, data: x.slice(i * PART, (i + 1) * PART) }))
}

/** Adds a piece; gives back the whole take once every piece is there. */
export function collect(box: Map<number, Uint8Array>, p: Part): Uint8Array | null {
  box.set(p.i, p.data)
  if (box.size < p.n) return null
  const out = new Uint8Array([...box.values()].reduce((a, x) => a + x.length, 0))
  for (let i = 0, at = 0; i < p.n; i++) { const x = box.get(i)!; out.set(x, at); at += x.length }
  return out
}

export function takeProject(takes: { name: string; wav: Uint8Array }[], date: number): Project {
  const d = new Date(date)
  return {
    id: newId(), date, master: 0.8, band: true,
    name: `Band take ${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`,
    tracks: takes.map(t => ({ id: newId(), name: t.name, kind: 'other', mute: false, solo: false, volume: 0.8, start: 0, blob: new Blob([t.wav as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }) })),
  }
}
