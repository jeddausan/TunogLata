import { useEffect, useRef } from 'react'
import type { Mic } from '../lib/audio'
import { useFrame } from './kit'

/** The sound itself, live: orange while tuning, teal in tune, a quiet line when nothing is playing. */
export function Wave({ mic, state }: { mic: Mic | null; state: 'idle' | 'on' | 'ok' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const buf = useRef(new Float32Array(4096))
  const size = useRef(0)
  const draw = () => {
    const c = ref.current, x = c?.getContext('2d')
    if (!c || !x) return
    const dpr = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h)
    const css = getComputedStyle(c), good = css.getPropertyValue('--good').trim(), main = css.getPropertyValue('--ring').trim()
    const g = x.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, good); g.addColorStop(1, state === 'ok' ? good : main)
    const n = 2048
    let from = 0, top = 0
    const b = buf.current
    if (mic) {
      mic.analyser.getFloatTimeDomainData(b)
      // Start each picture where the wave rises through zero, so a steady note stands still.
      for (let i = 1; i < b.length - n; i++) if (b[i - 1] < 0 && b[i] >= 0) { from = i; break }
      for (const v of b) top = Math.max(top, Math.abs(v))
    }
    const loud = Math.min(1, top / 0.02)
    size.current += (loud - size.current) * 0.2
    const amp = (h / 2 - 6) * size.current
    x.strokeStyle = g; x.lineWidth = 2.5; x.lineJoin = 'round'; x.shadowColor = state === 'ok' ? good : main; x.shadowBlur = 10
    x.beginPath()
    for (let i = 0; i <= w; i += 1.5) {
      const edge = Math.sin((Math.PI * i) / w)
      const v = mic && top > 0 ? (b[from + Math.floor((i / w) * (n - 1))] / top) * amp : 0
      const y = h / 2 - v * edge - (1 - size.current) * 5 * edge * Math.sin((i / w) * Math.PI * 6)
      if (i) x.lineTo(i, y); else x.moveTo(i, y)
    }
    x.stroke()
  }
  useFrame(!!mic, draw)
  useEffect(() => { size.current = 0; draw(); addEventListener('resize', draw); return () => removeEventListener('resize', draw) }, [mic])
  return <canvas ref={ref} className="wave" aria-hidden="true" />
}
