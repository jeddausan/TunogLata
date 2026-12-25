/** One mixer channel: what happens to a player's instrument before the effects. */
/** `held` is a strip silenced because another one is soloed. */
export interface Strip { mute: boolean; solo: boolean; held: boolean; pad: boolean; lowcut: boolean; gain: number; high: number; mid: number; low: number; pan: number }
export const FLAT: Strip = { mute: false, solo: false, held: false, pad: false, lowcut: false, gain: 0, high: 0, mid: 0, low: 0, pan: 0 }

export function cleanStrip(raw: any): Strip {
  const n = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 0)
  return { mute: raw?.mute === true, solo: raw?.solo === true, held: raw?.held === true, pad: raw?.pad === true, lowcut: raw?.lowcut === true, gain: n(raw?.gain, -12, 24), high: n(raw?.high, -15, 15), mid: n(raw?.mid, -15, 15), low: n(raw?.low, -15, 15), pan: n(raw?.pan, -100, 100) }
}

/** The level Auto level aims for, with room left above it. */
const AIM = -12
/** The gain that brings what was heard to a comfortable level. `db` is the loudest peak; `heard` says it was measured after the strip. */
export function autoGain(db: number, s: Strip, heard: boolean): number | 'hot' | 'quiet' {
  const pad = s.pad ? 26 : 0, raw = heard ? db - s.gain + pad : db
  if (db <= -100 || raw < -50) return 'quiet'
  if (raw > -1) return 'hot'
  return Math.max(-12, Math.min(24, Math.round(AIM - raw + pad)))
}
