import { audio, capture, micProblem, openMic } from './audio'
import { TEST_CLICKS, measureDelay } from './notes'
import { mix } from './synth'

export const wait = (s: number) => new Promise<void>(r => setTimeout(r, s * 1000))

/** Plays a few clicks and listens for them. Gives the delay in ms, or a message saying what to do. */
export async function checkTiming(): Promise<{ ms: number } | { problem: string }> {
  let mic
  try { mic = await openMic() } catch (e) { return { problem: micProblem(e) } }
  const cap = await capture(mic)
  try {
    await wait(0.4)
    const c = audio(), from = c.currentTime + 0.2, clicks = TEST_CLICKS.map(t => from + 0.1 + t)
    for (const t of clicks) {
      const o = c.createOscillator(), g = c.createGain()
      o.type = 'square'; o.frequency.value = 1500
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.001); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
      o.connect(g).connect(mix()); o.start(t); o.stop(t + 0.05)
    }
    const to = clicks[clicks.length - 1] + 0.8
    for (let i = 0; cap.until() < to && i < 80; i++) await wait(0.1)
    const d = measureDelay(cap.read(from, to), cap.rate, clicks.map(t => t - from))
    return d === null ? { problem: 'The clicks were not heard. Unplug headphones, turn the volume up, find a quieter spot and try again.' } : { ms: Math.round(d * 1000) }
  } finally { cap.close(); mic.close() }
}
