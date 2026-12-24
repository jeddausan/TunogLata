/** Measures how late sound arrives from another device: beeps go out, come straight back and are timed. */
const GAP = 0.75, BEEPS = 8

/** When each beep begins, in seconds. A beep must follow some silence. */
export function onsets(x: Float32Array, rate: number, start: number, level = 0.1): number[] {
  const out: number[] = []
  let last = -Infinity
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > level) { if (i - last > rate * 0.2) out.push(start + i / rate); last = i }
  return out
}

/** Middle round trip in milliseconds, or null when too few beeps came back. */
export function roundTrip(sent: number[], heard: number[]): number | null {
  const got = sent.flatMap(s => { const h = heard.find(t => t >= s && t - s < GAP * 0.9); return h === undefined ? [] : [(h - s) * 1000] }).sort((a, b) => a - b)
  return got.length < sent.length / 2 ? null : got[Math.floor(got.length / 2)]
}

/** One way, player to ear: the trip, plus both devices' input and output delay when both are known. */
export function total(trip: number, mine: number | null, theirs: number | null) {
  const whole = mine !== null && theirs !== null
  return { ms: Math.round(trip / 2 + (whole ? (mine + theirs) / 2 : 0)), whole }
}

export function verdict({ ms, whole }: { ms: number; whole: boolean }) {
  if (ms > 45) return `Too late to play to${whole ? '' : ', even before each device’s own delay'}.`
  if (!whole) return 'Not the full delay yet. Run the sound delay check (Practice, Exercises) on both devices, then test again.'
  return ms <= 30 ? 'Good enough to play to.' : 'Noticeable. It might work for slow songs.'
}

/** Sends the beeps with `call` and times their return. Takes about 7 seconds. */
export async function measure(c: AudioContext, call: (out: MediaStream) => Promise<MediaStream>): Promise<number | null> {
  const out = c.createMediaStreamDestination()
  const tone = c.createOscillator(), gate = c.createGain()
  tone.frequency.value = 1000; gate.gain.value = 0
  tone.connect(gate).connect(out); tone.start()
  let close = () => {}
  try {
    const back = await call(out.stream)
    close = () => back.getTracks().forEach(t => t.stop())
    const { listen } = await import('./remote')
    const ear = await listen(c, back)
    try {
      const sent = Array.from({ length: BEEPS }, (_, i) => c.currentTime + 1 + i * GAP)
      for (const t of sent) { gate.gain.setValueAtTime(0.8, t); gate.gain.setValueAtTime(0, t + 0.05) }
      const end = sent[BEEPS - 1] + GAP
      await new Promise(r => setTimeout(r, (end - c.currentTime) * 1000 + 200))
      const from = sent[0] - 0.1
      return roundTrip(sent, onsets(ear.capture.read(from, end), ear.capture.rate, Math.round(from * ear.capture.rate) / ear.capture.rate))
    } finally { ear.close() }
  } finally { close(); tone.stop(); gate.disconnect() }
}
