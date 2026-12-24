/** Changes the key of a recording without changing its length: stretch (WSOLA), then resample. */

export async function pitchShift(chans: Float32Array[], rate: number, semitones: number, progress: (p: number) => void = () => {}, cancelled = () => false): Promise<Float32Array[] | null> {
  const ratio = 2 ** (semitones / 12)
  const size = Math.round(rate * 0.09) & ~1, hopOut = size / 2, seek = Math.round(rate * 0.018)
  const hopIn = hopOut / ratio
  const len = chans[0].length
  const mono = chans.length === 1 ? chans[0] : chans[0].map((v, i) => (v + chans[1][i]) / 2)
  const outLen = Math.ceil(len * ratio) + size * 2
  const out = chans.map(() => new Float32Array(outLen))
  const win = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
  const at = (i: number) => (i >= 0 && i < len ? mono[i] : 0)
  let prev = 0, last = performance.now()
  const frames = Math.ceil(len / hopIn) + 1
  for (let f = 0; f < frames; f++) {
    const want = Math.round(f * hopIn)
    let pos = want
    if (f > 0) {
      // Pick the slice that best continues the one before it; coarse pass, then fine.
      const cont = prev + hopOut
      const score = (p: number, skip: number) => { let ab = 0, bb = 1e-9; for (let i = 0; i < hopOut; i += skip) { const b = at(p + i); ab += at(cont + i) * b; bb += b * b } return ab / Math.sqrt(bb) }
      let best = -Infinity
      for (let d = -seek; d <= seek; d += 6) { const s = score(want + d, 12); if (s > best) { best = s; pos = want + d } }
      const mid = pos; best = -Infinity
      for (let d = -6; d <= 6; d++) { const s = score(mid + d, 6); if (s > best) { best = s; pos = mid + d } }
    }
    prev = pos
    const o = f * hopOut
    chans.forEach((c, k) => { const y = out[k]; for (let i = 0; i < size && o + i < outLen; i++) { const j = pos + i; if (j >= 0 && j < len) y[o + i] += c[j] * win[i] } })
    if (performance.now() - last > 40) {
      progress(f / frames)
      await new Promise(r => setTimeout(r))
      if (cancelled()) return null
      last = performance.now()
    }
  }
  return out.map(y => {
    const r = new Float32Array(len)
    for (let i = 0; i < len; i++) {
      const p = i * ratio, j = Math.floor(p), t = p - j
      const a = y[j - 1] ?? 0, b = y[j] ?? 0, c = y[j + 1] ?? 0, d = y[j + 2] ?? 0
      r[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    }
    return r
  })
}

export function wav(chans: Float32Array[], rate: number): Blob {
  const n = chans[0].length, k = chans.length
  const buf = new ArrayBuffer(44 + n * k * 2), v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * k * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true)
  v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, rate, true); v.setUint32(28, rate * k * 2, true)
  v.setUint16(32, k * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * k * 2, true)
  const pcm = new Int16Array(buf, 44)
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) pcm[i * k + c] = Math.max(-1, Math.min(1, chans[c][i])) * 32767
  return new Blob([buf], { type: 'audio/wav' })
}
