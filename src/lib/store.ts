import { DEFAULT_METRO, METERS, SUBDIVISIONS, clampBpm, type Level, type MetroConfig } from './rhythm'
import type { Tuning } from './music'
import { ROWS, STYLES, type Groove } from './styles'
import { saveFile } from './files'

export interface Preset { id: string; name: string; config: MetroConfig }
export interface SavedGroove { id: string; name: string; bpm: number; root: number; data: Groove }
export interface BackingSetup { text: string; style: string; bpm: number; bass: boolean; drums: boolean; keys: boolean }
export interface SavedBacking { id: string; name: string; setup: BackingSetup }
export interface Song { id: string; title: string; artist: string; bpm: number; body: string; shift: number }
export interface Setlist { id: string; name: string; songs: string[] }
export interface AppData {
  version: 1
  a4: number
  tuningId: string
  customTunings: Tuning[]
  metro: MetroConfig
  presets: Preset[]
  lefty: boolean
  groove: { bpm: number; root: number; data: Groove }
  grooves: SavedGroove[]
  backing: BackingSetup
  backings: SavedBacking[]
  songs: Song[]
  setlists: Setlist[]
  goal: number
  log: Record<string, number>
  best: Record<string, number>
  /** Milliseconds sound takes to leave the speaker and reach the app, or null before the timing check. */
  delay: number | null
}

export const newId = () => Math.random().toString(36).slice(2, 10)
const KEY = 'tunoglata.v1'
export const DEFAULTS: AppData = { version: 1, a4: 440, tuningId: 'bass4', customTunings: [], metro: DEFAULT_METRO, presets: [],
  lefty: false,
  groove: { bpm: STYLES[2].bpm, root: 4, data: STYLES[2].groove }, grooves: [],
  backing: { text: '| Am | F | C | G |', style: 'pop', bpm: 100, bass: false, drums: true, keys: true }, backings: [],
  songs: [], setlists: [], goal: 20, log: {}, best: {}, delay: null,
}

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d
const text = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : d)
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [])

function cleanMetro(m: any): MetroConfig {
  const d = DEFAULT_METRO
  if (!m || typeof m !== 'object') return d
  const beats = Array.isArray(m.beats) && m.beats.length >= 1 && m.beats.length <= 16 && m.beats.every((b: unknown) => b === 0 || b === 1 || b === 2)
    ? (m.beats as Level[]) : d.beats
  return {
    bpm: clampBpm(num(m.bpm, 20, 300, d.bpm)),
    meter: METERS.find(x => x.name === m.meter && x.beats.length === beats.length)?.name ?? 'custom',
    beats,
    sub: SUBDIVISIONS.find(s => s.id === m.sub)?.id ?? 'none',
    volume: typeof m.volume === 'number' && m.volume >= 0 && m.volume <= 1 ? m.volume : d.volume,
    trainer: { on: m.trainer?.on === true, step: num(m.trainer?.step, 1, 20, 5), everyBars: num(m.trainer?.everyBars, 1, 32, 4), target: num(m.trainer?.target, 20, 300, 130) },
    silent: { on: m.silent?.on === true, play: num(m.silent?.play, 1, 16, 3), mute: num(m.silent?.mute, 1, 16, 1) },
  }
}

function cleanGroove(g: any): { bpm: number; root: number; data: Groove } {
  const d = g?.data
  return {
    bpm: num(g?.bpm, 40, 240, 96), root: num(g?.root, 0, 11, 4),
    data: {
      drums: Object.fromEntries(ROWS.map(r => [r.id, Array.from({ length: 16 }, (_, i) => d?.drums?.[r.id]?.[i] === true)])) as Groove['drums'],
      bass: Array.from({ length: 16 }, (_, i) => { const v = d?.bass?.[i]; return Number.isInteger(v) && v >= 0 && v <= 12 ? v : null }),
      swing: d?.swing === 8 || d?.swing === 16 ? d.swing : 0, slap: d?.slap === true,
    },
  }
}
function cleanBacking(b: any): BackingSetup {
  return {
    text: typeof b?.text === 'string' ? b.text.slice(0, 6000) : DEFAULTS.backing.text,
    style: STYLES.find(s => s.id === b?.style)?.id ?? 'pop', bpm: num(b?.bpm, 40, 240, 100),
    bass: b?.bass === true, drums: b?.drums !== false, keys: b?.keys !== false,
  }
}
const numbers = (o: any, ok: (k: string) => boolean): Record<string, number> =>
  Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => ok(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0)) as Record<string, number>

/** Turns anything read from storage or a backup file into safe, complete data. */
export function clean(raw: any): AppData {
  if (!raw || typeof raw !== 'object') return DEFAULTS
  return {
    version: 1,
    a4: num(raw.a4, 415, 466, 440),
    tuningId: text(raw.tuningId, 'bass4'),
    customTunings: list(raw.customTunings)
      .filter(t => Array.isArray(t.notes) && t.notes.length >= 1 && t.notes.length <= 8 && t.notes.every((n: unknown) => Number.isInteger(n) && (n as number) >= 19 && (n as number) <= 83))
      .map((t, i) => ({ id: text(t.id, `custom-${i}`), name: text(t.name, 'My tuning'), group: 'My tunings', notes: t.notes, custom: true })),
    metro: cleanMetro(raw.metro),
    presets: list(raw.presets).map((p, i) => ({ id: text(p.id, `preset-${i}`), name: text(p.name, 'Preset'), config: cleanMetro(p.config) })),
    lefty: raw.lefty === true,
    groove: raw.groove ? cleanGroove(raw.groove) : DEFAULTS.groove,
    grooves: list(raw.grooves).map((g, i) => ({ id: text(g.id, `groove-${i}`), name: text(g.name, 'Groove'), ...cleanGroove(g) })),
    backing: cleanBacking(raw.backing),
    backings: list(raw.backings).map((b, i) => ({ id: text(b.id, `backing-${i}`), name: text(b.name, 'Backing track'), setup: cleanBacking(b.setup) })),
    songs: list(raw.songs).map((s, i) => ({
      id: text(s.id, `song-${i}`), title: text(s.title, 'Untitled'), artist: text(s.artist, ''), bpm: num(s.bpm, 0, 300, 0),
      body: typeof s.body === 'string' ? s.body.slice(0, 100000) : '', shift: num(s.shift, -11, 11, 0),
    })),
    setlists: list(raw.setlists).map((s, i) => ({ id: text(s.id, `set-${i}`), name: text(s.name, 'Setlist'), songs: Array.isArray(s.songs) ? s.songs.filter((x: unknown) => typeof x === 'string') : [] })),
    goal: num(raw.goal, 5, 240, 20),
    log: numbers(raw.log, k => /^\d{4}-\d\d-\d\d$/.test(k)),
    best: numbers(raw.best, k => /^[a-z-]{1,30}$/.test(k)),
    delay: typeof raw.delay === 'number' && raw.delay >= 0 && raw.delay <= 700 ? raw.delay : null,
  }
}

export function load(): AppData {
  try { return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return DEFAULTS }
}
export function save(data: AppData) {
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* private mode: runs without saving */ }
}

export function parseBackup(file: string): AppData {
  const raw = JSON.parse(file)
  if (raw?.app !== 'tunoglata' || !raw.data) throw new Error('not a backup')
  return clean(raw.data)
}

export async function saveBackup(data: AppData): Promise<boolean> {
  const body = JSON.stringify({ app: 'tunoglata', data }, null, 2)
  const d = new Date()
  const filename = `tunoglata-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
  return saveFile(filename, new Blob([body], { type: 'application/json' }))
}
