import type { BandCount } from './countin'
import { FLAT, cleanStrip, type Strip } from './strip'
/** Mixer settings saved to use again. `who` is a member's name, or empty for this device's own player. */
export interface Mix { id: string; name: string; main: number; channels: { who: string; strip: Strip; fx: Fx; level: number }[] }
import { SCALES, ARPEGGIOS } from './theory'
import { DEFAULT_METRO, METERS, SOUNDS, SUBDIVISIONS, clampBpm, type Level, type MetroConfig } from './rhythm'
import type { Tuning } from './music'
import { ROWS, STYLES, type Groove } from './styles'
import { saveFile } from './files'
import { LIBRARY, merge, same } from './merge'
import type { Mark } from './drill'
import type { Find } from './search'
import { BANDS, DEFAULT_FX, NOTE_LENGTHS, type Fx } from './fx'

export interface Preset { id: string; name: string; config: MetroConfig }
export interface SavedGroove { id: string; name: string; bpm: number; root: number; data: Groove }
export interface BackingSetup { text: string; style: string; bpm: number; bass: boolean; drums: boolean; keys: boolean }
export interface SavedBacking { id: string; name: string; setup: BackingSetup }
export interface Song { id: string; title: string; artist: string; bpm: number; body: string; shift: number; key: string }
export interface Setlist { id: string; name: string; songs: string[] }
export interface RoutineItem { id: string; name: string; min: number }
export interface AppData {
  fx: Fx
  fxPresets: { id: string; name: string; fx: Fx }[]
  routine: RoutineItem[]
  /** Seconds spent on each routine item on one day. */
  routineDay: { day: string; secs: Record<string, number> }
  /** Fastest exercise tempo of each day. */
  tempos: Record<string, number>
  /** Progression builder: chord numbers of the key, 0 to 6. */
  prog: number[]
  version: 1
  a4: number
  tuningId: string
  customTunings: Tuning[]
  metro: MetroConfig
  presets: Preset[]
  lefty: boolean
  /** Hue of the accent color, or null for the app's orange. */
  accent: number | null
  /** Name shown to a band, and how loud this player hears their own input, in percent. */
  player: string
  monitor: number
  /** Chosen sound input, or empty for the device's own choice. */
  input: string
  /** Chosen sound output, or empty for the device's own choice. */
  output: string
  /** This device's mixer channel, and the main volume in percent. */
  strip: Strip
  mixes: Mix[]
  /** How a band recording starts. */
  bandCount: BandCount
  /** Keep the metronome clicking while another app is in front. */
  background: boolean
  master: number
  /** Tools pinned to the top of Home. */
  pins: string[]
  micGain: number
  fret: { root: number; shape: string }
  groove: { bpm: number; root: number; data: Groove }
  grooves: SavedGroove[]
  backing: BackingSetup
  backings: SavedBacking[]
  songs: Song[]
  setlists: Setlist[]
  /** Songs opened from search, newest first. */
  finds: Find[]
  /** Sections and tempo of each practice song. */
  drills: Record<string, { marks: Mark[]; bpm: number }>
  train: { count: 'off' | 'start' | 'every'; from: number; step: number; to: number }
  goal: number
  log: Record<string, number>
  best: Record<string, number>
  /** Milliseconds sound takes to leave the speaker and reach the app, or null before the timing check. */
  delay: number | null
}

export const newId = () => Math.random().toString(36).slice(2, 10)
export const KEY = 'tunoglata.v1'
export const DEFAULTS: AppData = {
  fx: DEFAULT_FX, fxPresets: [], routineDay: { day: '', secs: {} }, tempos: {}, prog: [0, 5, 1, 4],
  routine: [{ id: 'warm', name: 'Finger Warmups', min: 5 }, { id: 'scale', name: 'Scale Drills', min: 10 }, { id: 'improv', name: 'Improvisation', min: 15 }, { id: 'song', name: 'Song Practice', min: 15 }], version: 1, a4: 440, tuningId: 'bass4', customTunings: [], metro: DEFAULT_METRO, presets: [],
  lefty: false, micGain: 1, accent: null, player: '', monitor: 100, input: '', output: '', strip: FLAT, mixes: [], bandCount: 'in', background: true, master: 100, pins: [], fret: { root: 4, shape: 'minpent' },
  groove: { bpm: STYLES[2].bpm, root: 4, data: STYLES[2].groove }, grooves: [],
  backing: { text: '| Am | F | C | G |', style: 'pop', bpm: 100, bass: false, drums: true, keys: true }, backings: [],
  songs: [], setlists: [], finds: [], drills: {}, train: { count: 'off', from: 60, step: 5, to: 100 }, goal: 20, log: {}, best: {}, delay: null,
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
    // Older versions had swing as its own kind of click.
    sub: m.sub === 'swing' ? 'eighths' : SUBDIVISIONS.find(s => s.id === m.sub)?.id ?? 'none',
    swing: m.sub === 'swing' ? 1 : typeof m.swing === 'number' && m.swing >= 0 && m.swing <= 1 ? m.swing : 0,
    sound: SOUNDS.find(s => s.id === m.sound)?.id ?? 'click',
    volume: typeof m.volume === 'number' && m.volume >= 0 && m.volume <= 1 ? m.volume : d.volume,
    trainer: { on: m.trainer?.on === true, step: num(m.trainer?.step, 1, 20, 5), everyBars: num(m.trainer?.everyBars, 1, 32, 4), target: num(m.trainer?.target, 20, 300, 130) },
    silent: { on: m.silent?.on === true, play: num(m.silent?.play, 1, 16, 3), mute: num(m.silent?.mute, 1, 16, 1) },
  }
}

function cleanGroove(g: any): { bpm: number; root: number; data: Groove } {
  const d = g?.data
  const steps = d?.steps === 32 ? 32 : 16, swing = d?.swing === 8 || d?.swing === 16 ? d.swing : 0
  return {
    bpm: num(g?.bpm, 40, 240, 96), root: num(g?.root, 0, 11, 4),
    data: {
      drums: Object.fromEntries(ROWS.map(r => [r.id, Array.from({ length: steps }, (_, i) => d?.drums?.[r.id]?.[i] === true)])) as Groove['drums'],
      bass: Array.from({ length: steps }, (_, i) => { const v = d?.bass?.[i]; return Number.isInteger(v) && v >= 0 && v <= 12 ? v : null }),
      swing, slap: d?.slap === true, steps, amount: typeof d?.amount === 'number' && d.amount >= 0 && d.amount <= 1 ? d.amount : swing ? 1 : 0,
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
function cleanFx(f: any): Fx {
  const d = DEFAULT_FX, n = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or)
  if (!f || typeof f !== 'object') return d
  return {
    on: f.on === true, preset: text(f.preset, 'Custom'), eq: BANDS.map((_, i) => n(f.eq?.[i], -12, 12, 0)),
    reverb: { on: f.reverb?.on === true, space: ['Room', 'Hall', 'Plate'].includes(f.reverb?.space) ? f.reverb.space : 'Hall', mix: n(f.reverb?.mix, 0, 100, 25), decay: n(f.reverb?.decay, 0.2, 5, 2) },
    delay: { on: f.delay?.on === true, note: f.delay?.note in NOTE_LENGTHS ? f.delay.note : '1/4 note', feedback: n(f.delay?.feedback, 0, 85, 30) },
    comp: { on: f.comp?.on === true, threshold: n(f.comp?.threshold, -48, 0, -18), gain: n(f.comp?.gain, 0, 12, 0) }, limiter: f.limiter === true,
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
    player: typeof raw.player === 'string' ? raw.player.slice(0, 30) : '',
    monitor: num(raw.monitor, 0, 200, 100),
    input: typeof raw.input === 'string' ? raw.input.slice(0, 200) : '',
    output: typeof raw.output === 'string' ? raw.output.slice(0, 200) : '',
    strip: cleanStrip(raw.strip),
    background: raw.background !== false,
    mixes: list(raw.mixes).slice(0, 20).map((m, i) => ({
      id: text(m.id, `mix-${i}`), name: text(m.name, 'Mix'), main: num(m.main, 0, 100, 100),
      channels: list(m.channels).slice(0, 12).map(c => ({ who: typeof c.who === 'string' ? c.who.slice(0, 30) : '', strip: cleanStrip(c.strip), fx: cleanFx(c.fx), level: num(c.level, 0, 200, 100) })),
    })),
    master: num(raw.master, 0, 100, 100),
    bandCount: raw.bandCount === 'off' || raw.bandCount === 'all' ? raw.bandCount : 'in',
    accent: typeof raw.accent === 'number' && raw.accent >= 0 && raw.accent < 360 ? Math.round(raw.accent) % 360 : null,
    pins: Array.isArray(raw.pins) ? [...new Set<string>(raw.pins.filter((x: unknown) => typeof x === 'string' && /^[a-z/]{1,30}$/.test(x)))].slice(0, 20) : [],
    micGain: typeof raw.micGain === 'number' && raw.micGain >= 0.5 && raw.micGain <= 4 ? raw.micGain : 1,
    fret: { root: num(raw.fret?.root, 0, 11, 4), shape: [...SCALES, ...ARPEGGIOS].find(s => s.id === raw.fret?.shape)?.id ?? 'minpent' },
    groove: raw.groove ? cleanGroove(raw.groove) : DEFAULTS.groove,
    grooves: list(raw.grooves).map((g, i) => ({ id: text(g.id, `groove-${i}`), name: text(g.name, 'Groove'), ...cleanGroove(g) })),
    backing: cleanBacking(raw.backing),
    backings: list(raw.backings).map((b, i) => ({ id: text(b.id, `backing-${i}`), name: text(b.name, 'Backing track'), setup: cleanBacking(b.setup) })),
    songs: list(raw.songs).map((s, i) => ({
      id: text(s.id, `song-${i}`), title: text(s.title, 'Untitled'), artist: text(s.artist, ''), bpm: num(s.bpm, 0, 300, 0),
      body: typeof s.body === 'string' ? s.body.slice(0, 100000) : '', shift: num(s.shift, -11, 11, 0), key: typeof s.key === 'string' ? s.key.slice(0, 20) : '',
    })),
    setlists: list(raw.setlists).map((s, i) => ({ id: text(s.id, `set-${i}`), name: text(s.name, 'Setlist'), songs: Array.isArray(s.songs) ? s.songs.filter((x: unknown) => typeof x === 'string') : [] })),
    finds: list(raw.finds).filter(f => (f.from === 'youtube' && /^[\w-]{11}$/.test(f.id)) || (f.from === 'audius' && /^\w{1,20}$/.test(f.id))).slice(0, 20).map(f => {
      const web = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v.slice(0, 500) : '')
      return { id: f.id, from: f.from, title: text(f.title, 'Song'), artist: text(f.artist, ''), art: web(f.art), secs: num(f.secs, 0, 9000, 0), page: web(f.page) }
    }),
    drills: Object.fromEntries(Object.entries(raw.drills && typeof raw.drills === 'object' ? raw.drills as Record<string, any> : {}).filter(([k, v]) => /^[\w-]{1,24}$/.test(k) && v && typeof v === 'object').slice(-200).map(([k, v]) => [k, {
      marks: list(v.marks).filter(m => typeof m.t === 'number' && Number.isFinite(m.t) && m.t >= 0).slice(0, 40).map(m => ({ t: m.t, name: text(m.name, 'Section') })).sort((x, y) => x.t - y.t),
      bpm: v.bpm ? num(v.bpm, 40, 240, 0) : 0,
    }])),
    train: { count: raw.train?.count === 'start' || raw.train?.count === 'every' ? raw.train.count : 'off', from: num(raw.train?.from, 40, 150, 60), step: num(raw.train?.step, 5, 20, 5), to: num(raw.train?.to, 40, 150, 100) },
    fx: raw.fx ? cleanFx(raw.fx) : DEFAULT_FX,
    fxPresets: list(raw.fxPresets).map((x, i) => ({ id: text(x.id, `fx-${i}`), name: text(x.name, 'Preset'), fx: cleanFx(x.fx) })),
    routine: Array.isArray(raw.routine) ? list(raw.routine).map((r, i) => ({ id: text(r.id, `r-${i}`), name: text(r.name, 'Practice'), min: num(r.min, 1, 120, 10) })) : DEFAULTS.routine,
    routineDay: { day: typeof raw.routineDay?.day === 'string' ? raw.routineDay.day.slice(0, 10) : '', secs: numbers(raw.routineDay?.secs, k => k.length < 40) },
    tempos: numbers(raw.tempos, k => /^\d{4}-\d\d-\d\d$/.test(k)),
    prog: Array.isArray(raw.prog) && raw.prog.length <= 16 ? raw.prog.filter((x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6) : DEFAULTS.prog,
    goal: num(raw.goal, 5, 240, 20),
    log: numbers(raw.log, k => /^\d{4}-\d\d-\d\d$/.test(k)),
    best: numbers(raw.best, k => /^[a-z-]{1,30}$/.test(k)),
    delay: typeof raw.delay === 'number' && raw.delay >= 0 && raw.delay <= 700 ? raw.delay : null,
  }
}

/** The last data that opened well, and data that did not open. Both are given up when the real data needs the room. */
const LAST = `${KEY}.last`, DAMAGED = `${KEY}.damaged`
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const put = (key: string, text: string) => { try { localStorage.setItem(key, text); return true } catch { return false } }
const drop = (key: string) => { try { localStorage.removeItem(key) } catch { /* private mode */ } }
function parse(text: string | null): AppData | null {
  try { const raw = JSON.parse(text ?? ''); return raw && typeof raw === 'object' && !Array.isArray(raw) ? clean(raw) : null } catch { return null }
}

/** What this tab and the storage agreed on last. Another tab may have saved since. */
let base = DEFAULTS
let broken: { copy: boolean; text: string } | null = null
/** Set when the saved data could not be read: whether a good copy took its place, and the text itself. */
export const damage = () => broken

export function load(): AppData {
  const text = read(KEY), found = parse(text)
  if (found) { put(LAST, text!); broken = null; return (base = found) }
  const copy = parse(read(LAST))
  broken = text === null ? null : { copy: !!copy, text }
  if (text !== null) put(DAMAGED, text)
  return (base = copy ?? DEFAULTS)
}

/**
 * Saves what changed in this tab on top of what is stored now, so two open tabs never erase each other's work.
 * Returns the data with the other tab's songs and lists added. Sound and tempo settings stay as they are in this tab.
 */
export function sync(mine: AppData): { data: AppData; ok: boolean } {
  const theirs = parse(read(KEY)), all = merge(base, mine, theirs ?? base)
  if (!theirs || !same(all, theirs)) {
    const text = JSON.stringify(all)
    let ok = put(KEY, text)
    for (const spare of [LAST, DAMAGED]) if (!ok) { drop(spare); ok = put(KEY, text) }
    if (!ok) return { data: mine, ok }
  }
  const news = LIBRARY.filter(k => !same(all[k], mine[k]))
  base = news.length ? { ...mine, ...Object.fromEntries(news.map(k => [k, all[k]])) } : mine
  return { data: base, ok: true }
}

export function parseBackup(file: string): AppData {
  const raw = JSON.parse(file)
  if (raw?.app !== 'tunoglata' || !raw.data) throw new Error('not a backup')
  return clean(raw.data)
}

export async function saveBackup(data: AppData): Promise<boolean> {
  const body = JSON.stringify({ app: 'tunoglata', data }, null, 2)
  const d = new Date()
  const filename = `klevo-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
  return saveFile(filename, new Blob([body], { type: 'application/json' }))
}
