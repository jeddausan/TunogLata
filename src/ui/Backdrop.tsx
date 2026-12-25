const W = 1200, HALF = W / 6
/** One string as a smooth wave, `high` pixels from rest to peak. */
const wave = (high: number) => `M0 60${Array.from({ length: 6 }, (_, i) => `c${HALF * 0.3642} ${(i % 2 ? 1 : -1) * high / 0.75} ${HALF * 0.6358} ${(i % 2 ? 1 : -1) * high / 0.75} ${HALF} 0`).join('')}`

/** Four bass strings swaying slowly behind every screen. Each is its own layer, so only the graphics chip works and the sound is left alone. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      {[24, 32, 28, 36].map((high, i) => <svg key={i} viewBox={`0 0 ${W} 120`} preserveAspectRatio="none"><path d={wave(high)} /></svg>)}
    </div>
  )
}
