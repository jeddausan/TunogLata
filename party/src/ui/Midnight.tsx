import { useEffect, useRef, useState } from 'react'
import { countdown, secondsLeft } from '../lib/countdown'
import { useAwake, useNow } from './hooks'

export function Midnight() {
  useAwake()
  const now = useNow()
  const [preview, setPreview] = useState(0) // end time of a 10 second test run
  const real = countdown(now)
  const test = preview ? secondsLeft(preview, now.getTime(), 10) : null
  const party = test === 0 || (test === null && real.newYear)
  const clock = [real.hours, real.minutes, real.seconds].map(n => String(n).padStart(2, '0')).join(':')
  return (
    <div className="stage">
      {party && <Fireworks />}
      {party ? <strong>Happy New Year {real.year}!</strong>
        : test !== null ? <strong className="big">{test}</strong>
        : (
          <>
            <span>{real.days > 0 ? `${real.days} ${real.days === 1 ? 'day' : 'days'} and` : 'Almost there'}</span>
            <strong className="big">{clock}</strong>
            <span>until {real.year}</span>
          </>
        )}
      <button onClick={() => setPreview(preview ? 0 : Date.now() + 10_000)}>
        {preview ? 'Back to the real countdown' : 'Try it with 10 seconds'}
      </button>
    </div>
  )
}

const COLOURS = ['#ffc94d', '#ff6b6b', '#6be3b0', '#7fb8ff', '#ff9ce3']
type Spark = { x: number; y: number; vx: number; vy: number; life: number; colour: string }

function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let sparks: Spark[] = []
    let frame = 0, next = 0, before = performance.now()
    const draw = (now: number) => {
      const step = Math.min((now - before) / 1000, 0.05)
      before = now
      if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight }
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (now > next) {
        next = now + 450
        const x = canvas.width * (0.15 + Math.random() * 0.7)
        const y = canvas.height * (0.1 + Math.random() * 0.4)
        const colour = COLOURS[Math.floor(Math.random() * COLOURS.length)]
        for (let i = 0; i < 48; i++) {
          const angle = (i / 48) * Math.PI * 2, speed = 60 + Math.random() * 140
          sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.6, colour })
        }
      }
      sparks = sparks.filter(s => (s.life -= step) > 0)
      for (const s of sparks) {
        s.vy += 80 * step; s.x += s.vx * step; s.y += s.vy * step
        ctx.globalAlpha = Math.min(1, s.life)
        ctx.fillStyle = s.colour
        ctx.fillRect(s.x, s.y, 3, 3)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={ref} aria-hidden="true" />
}
