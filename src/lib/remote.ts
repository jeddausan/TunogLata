/** Sound arriving from another device, inside this device's audio engine. */
import { capture } from './audio'

export function tap(c: AudioContext, stream: MediaStream) {
  // Chrome only feeds a remote stream to Web Audio while a media element plays it, so this one does, silently.
  const el = new Audio(); el.muted = true; el.srcObject = stream; void el.play().catch(() => {})
  const source = c.createMediaStreamSource(stream)
  return { source, close: () => { source.disconnect(); el.srcObject = null } }
}

export async function listen(c: AudioContext, stream: MediaStream) {
  const t = tap(c, stream), analyser = c.createAnalyser()
  t.source.connect(analyser)
  const cap = await capture({ analyser } as Parameters<typeof capture>[0])
  return { capture: cap, close: () => { cap.close(); t.close() } }
}

/** A stream that repeats whatever arrives, for the delay test. Nothing is played aloud. */
export function mirror(c: AudioContext) {
  const out = c.createMediaStreamDestination()
  let t: ReturnType<typeof tap> | null = null
  return {
    stream: out.stream,
    hear: (s: MediaStream) => { t?.close(); t = tap(c, s); t.source.connect(out) },
    close: () => { t?.close(); t = null },
  }
}
