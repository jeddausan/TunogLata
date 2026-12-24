/** One mixer channel: what happens to a player's instrument before the effects. */
export interface Strip { pad: boolean; lowcut: boolean; gain: number; high: number; mid: number; low: number; pan: number }
export const FLAT: Strip = { pad: false, lowcut: false, gain: 0, high: 0, mid: 0, low: 0, pan: 0 }

export function cleanStrip(raw: any): Strip {
  const n = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 0)
  return { pad: raw?.pad === true, lowcut: raw?.lowcut === true, gain: n(raw?.gain, -12, 24), high: n(raw?.high, -15, 15), mid: n(raw?.mid, -15, 15), low: n(raw?.low, -15, 15), pan: n(raw?.pan, -100, 100) }
}
