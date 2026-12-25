import type { AppData } from './store'

/** Saved lists whose items have an id, and saved records keyed by name. Everything else is a setting. */
const LISTS = ['customTunings', 'presets', 'fxPresets', 'mixes', 'grooves', 'backings', 'songs', 'setlists', 'finds', 'routine'] as const
const RECORDS = ['log', 'best', 'tempos', 'drills'] as const
export const LIBRARY: readonly (keyof AppData)[] = [...LISTS, ...RECORDS]

/** Same content, whatever order the fields are in. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(k => same(x[k], y[k]))
}

/** Per entry: a change made here wins, otherwise what is there now. An edit always beats a deletion. */
function entries<T>(base: Map<string, T>, mine: Map<string, T>, theirs: Map<string, T>) {
  const out = new Map<string, T>()
  for (const [k, v] of mine) {
    if (!same(v, base.get(k)) || !base.has(k)) out.set(k, v)
    else if (theirs.has(k)) out.set(k, theirs.get(k)!)
  }
  for (const [k, v] of theirs) if (!mine.has(k) && (!base.has(k) || !same(v, base.get(k)))) out.set(k, v)
  return out
}

/** Puts together what changed here (`base` to `mine`) and what is there now (`theirs`). */
export function merge(base: AppData, mine: AppData, theirs: AppData): AppData {
  const out: Record<string, unknown> = { ...theirs }
  for (const key of Object.keys(mine) as (keyof AppData)[]) {
    const b = base[key], m = mine[key], t = theirs[key]
    if (same(m, b)) continue
    if (same(t, b)) { out[key] = m; continue }
    if ((LISTS as readonly string[]).includes(key)) {
      const map = (l: unknown) => new Map((l as { id: string }[]).map(x => [x.id, x]))
      out[key] = [...entries(map(b), map(m), map(t)).values()]
    } else if ((RECORDS as readonly string[]).includes(key)) {
      const map = (r: unknown) => new Map(Object.entries(r as object))
      out[key] = Object.fromEntries(entries(map(b), map(m), map(t)))
    } else out[key] = m
  }
  return out as unknown as AppData
}
