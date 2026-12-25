import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { AppData } from '../lib/store'
import { closes, follow, settle, speed, type Point } from '../lib/drag'
import { glide, lists, slideFrom } from '../lib/glide'
import { merge } from '../lib/merge'

export interface Store { data: AppData; set: (change: Partial<AppData> | ((d: AppData) => Partial<AppData>)) => void; /** The newest data, also right after a `set`. */ peek: () => AppData; say: (msg: string, undo?: () => void) => void; go: (page: string, open?: string) => void; /** Something the last `go` asked the screen to open. */ open: string }
export const StoreContext = createContext<Store>(null!)
export const useStore = () => useContext(StoreContext)

/** The laptop layout, the same test as in style.css. */
const wide = matchMedia('(min-width: 960px) and (min-height: 560px)')
const onWide = (f: () => void) => { wide.addEventListener('change', f); return () => wide.removeEventListener('change', f) }
export const useWide = () => useSyncExternalStore(onWide, () => wide.matches)

export function Seg<T extends string | number>({ label, options, value, start, onChange }: { label: string; start?: boolean; options: { id: T; name: string; icon?: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  // The highlight slides from the option it leaves.
  const box = useRef<HTMLDivElement>(null), was = useRef(value)
  useLayoutEffect(() => {
    const spot = (v: T) => { const b = box.current!.children[options.findIndex(o => o.id === v)] as HTMLElement | undefined; return b && { b, x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth } }
    const a = spot(was.current), z = spot(value)
    was.current = value
    if (!a || !z || a.b === z.b) return
    const s = slideFrom(a, z)
    z.b.style.setProperty('--dx', `${s.x}px`); z.b.style.setProperty('--dy', `${s.y}px`); z.b.style.setProperty('--dk', String(s.k))
  }, [value])
  return (
    <div ref={box} className={start ? 'seg new' : 'seg'} role="radiogroup" aria-label={label}>
      {options.map(o => <button key={o.id} role="radio" aria-checked={o.id === value} aria-label={o.icon ? o.name : undefined} onClick={() => onChange(o.id)}>{o.icon ?? o.name}</button>)}
    </div>
  )
}

export function Stepper({ label, value, min, max, step = 1, unit = '', start, onChange }: { label: string; start?: boolean; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const to = (v: number) => onChange(Math.min(max, Math.max(min, v)))
  return (
    <div className={start ? 'stepper new' : 'stepper'}>
      <span>{label}</span>
      <button aria-label={`${label}: less`} disabled={value <= min} onClick={() => to(value - step)}>−</button>
      <output>{value}{unit}</output>
      <button aria-label={`${label}: more`} disabled={value >= max} onClick={() => to(value + step)}>+</button>
    </div>
  )
}

export function Toggle({ label, on, start, onChange }: { label: string; start?: boolean; on: boolean; onChange: (v: boolean) => void }) {
  return <button className={start ? 'toggle new' : 'toggle'} role="switch" aria-checked={on} onClick={() => onChange(!on)}><span>{label}</span><i /></button>
}

export function Pick({ label, value, start, onChange, children }: { label: string; start?: boolean; value: string | number; onChange: (v: string) => void; children: ReactNode }) {
  return <label className={start ? 'pick new' : 'pick'}><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>
}

/** Where the last tapped control was, so panels can open from it. */
let tapped: DOMRect | null = null
addEventListener('click', e => {
  const b = (e.target as Element).closest?.('button, a, label') as HTMLElement | null
  if (!b) return
  // The button may still be pressed in, so work out its full size around the same centre.
  const r = b.getBoundingClientRect(), w = b.offsetWidth * zoom(), h = b.offsetHeight * zoom()
  tapped = new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h)
}, true)

/** How much larger than normal the page is drawn (see the big screen rules in style.css). */
const zoom = () => parseFloat(getComputedStyle(document.documentElement).zoom) || 1

/** With `menu` the panel sits right next to its button; otherwise it is a sheet that grows out of it. */
const SheetContext = createContext<(() => void) | null>(null)
/** With `dirty`, closing asks first, so typed text is not lost by a tap outside. */
export function Sheet({ title, menu, dirty, onClose, children }: { title: string; menu?: boolean; dirty?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [leaving, setLeaving] = useState(false)
  const [from] = useState(tapped)
  const place = (): React.CSSProperties => {
    if (!menu || !from) return {}
    const z = zoom(), at = { left: from.left / z, right: from.right / z, top: from.top / z, bottom: from.bottom / z }
    const w = document.documentElement.clientWidth / z, h = innerHeight / z, width = Math.min(w - 32, Math.max(from.width / z, 400))
    const left = Math.min(w - 16 - width, Math.max(16, at.left + width > w - 16 ? at.right - width : at.left))
    const below = h - at.bottom - 24, above = at.top - 24
    return below >= 320 || below >= above ? { left, width, top: at.bottom + 8, maxHeight: below } : { left, width, top: 'auto', bottom: h - at.top + 8, maxHeight: above }
  }
  const [spot, setSpot] = useState(place)
  useLayoutEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    if (from) {
      // Measured without the opening animation, which starts smaller.
      const box = { left: d.offsetLeft, top: d.offsetTop }
      d.style.setProperty('--ox', `${(from.left + from.width / 2) / zoom() - box.left}px`)
      d.style.setProperty('--oy', `${(from.top + from.height / 2) / zoom() - box.top}px`)
    }
    // The button may have moved after the phone is turned, so use the full space then.
    const turn = () => menu && setSpot({ left: 16, top: 80, width: document.documentElement.clientWidth - 32, maxHeight: innerHeight - 96 })
    addEventListener('orientationchange', turn)
    return () => removeEventListener('orientationchange', turn)
  }, [from, menu])
  const [asking, setAsking] = useState(0)
  const leave = () => { if (leaving) return; setLeaving(true); setTimeout(onClose, 200) }
  const close = () => (dirty ? setAsking(n => n + 1) : leave())
  // The browser can close a dialog without asking the page (Android's back gesture), so it is opened again, with the question on top.
  const shut = () => { if (leaving) return; if (dirty) { ref.current?.showModal(); setAsking(n => n + 1) } else leave() }
  // On a phone a pop-up can be dragged down to close it. It can be caught again while it is still moving.
  const now = useRef({ dirty, leaving, onClose }); now.current = { dirty, leaving, onClose }
  useEffect(() => {
    const d = ref.current!, z = zoom()
    let y = 0, v = 0, frame = 0, held: { x: number; y: number; from: number; moving: boolean; points: Point[] } | null = null
    const put = (to: number) => { y = to; d.style.transform = to ? `translateY(${to}px)` : ''; d.style.setProperty('--shown', String(1 - Math.min(1, Math.max(0, to / out())))) }
    const out = () => innerHeight / z - d.offsetTop
    const spring = (to: number, done?: () => void) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { v = 0; if (done) done(); else put(0); return }
      const from = y, first = v, start = performance.now()
      const step = () => {
        const s = settle(from, first, to, (performance.now() - start) / 1000); v = s.v
        if (done ? s.y >= out() : Math.abs(s.y - to) < 0.5 && Math.abs(s.v) < 20) { frame = 0; v = 0; if (done) done(); else put(to); return }
        put(s.y); frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    const letGo = () => {
      if (!closes(y, v, out())) { if (y) spring(0); return }
      if (now.current.dirty) { spring(0); setAsking(n => n + 1) } else spring(out() + 48, () => now.current.onClose())
    }
    const down = (e: TouchEvent) => {
      const at = e.target as Element, t = e.touches[0]
      if (e.touches.length > 1) { if (held) { held = null; letGo() } return }
      if (wide.matches || now.current.leaving) return
      // Sliders, text and anything that scrolls sideways keep their own touches.
      if (!frame && (at.closest('input, select, textarea, .neck-scroll, .tabbox') || (d.scrollTop > 0 && !at.closest('header')))) return
      cancelAnimationFrame(frame); frame = 0
      held = { x: t.clientX / z, y: t.clientY / z, from: y, moving: y !== 0, points: [{ t: e.timeStamp, y }] }
    }
    const move = (e: TouchEvent) => {
      if (!held) return
      const t = e.touches[0], dx = t.clientX / z - held.x, dy = t.clientY / z - held.y
      if (!held.moving) {
        if (!dx && !dy) return
        if (dy <= 0 || Math.abs(dx) > dy || !e.cancelable) { held = null; return }
        held.moving = true; d.style.animation = 'none'
      }
      e.preventDefault()
      put(follow(held.from + dy, d.offsetHeight)); held.points.push({ t: e.timeStamp, y })
    }
    const up = (e: TouchEvent) => { if (!held) return; const h = held; held = null; if (!h.moving) return; h.points.push({ t: e.timeStamp, y }); v = speed(h.points); letGo() }
    d.addEventListener('touchstart', down, { passive: true }); d.addEventListener('touchmove', move, { passive: false }); d.addEventListener('touchend', up); d.addEventListener('touchcancel', up)
    return () => { cancelAnimationFrame(frame); d.removeEventListener('touchstart', down); d.removeEventListener('touchmove', move); d.removeEventListener('touchend', up); d.removeEventListener('touchcancel', up) }
  }, [])
  return (
    <SheetContext.Provider value={leave}>
    <dialog ref={ref} style={spot} className={(menu ? 'menu' : '') + (leaving ? ' leaving' : '')} aria-label={title} onCancel={e => { e.preventDefault(); close() }} onClose={shut} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }} onClick={e => { if (e.target === ref.current) close() }}>
      <div className="sheet">
        <header><h2>{title}</h2><button onClick={close}>Close</button></header>
        {children}
      </div>
    </dialog>
    {asking > 0 && <Sheet key={asking} menu title="Discard your changes?" onClose={() => setAsking(0)}>
      <p>What you changed here isn’t saved yet.</p>
      <div className="btns"><button onClick={() => setAsking(0)}>Keep editing</button><button className="danger" onClick={() => { setAsking(0); leave() }}>Discard</button></div>
    </Sheet>}
    </SheetContext.Provider>
  )
}

type Back = void | (() => unknown)
/** Runs a change and offers to take it back. `change` may return how to put back what is kept outside the store. */
export function useUndo() {
  const { peek, set, say } = useStore()
  return async (text: string, change: () => Back | Promise<Back>, near?: Element) => {
    const before = peek(), around = lists(near)
    let back: Back
    glide(around)
    try { back = await change() } catch { return say('That didn’t work. Close KLÉVO, open it and try again.') }
    const after = peek()
    say(text, () => { glide([...new Set([...around, ...lists()])]); if (after !== before) set(now => merge(after, before, now)); Promise.resolve(back?.()).catch(() => say('It could not be put back. This device may be out of space.')) })
  }
}

/** A delete button that asks once more before it acts, then offers Undo. */
export function Delete({ what, label = 'Delete', onDelete }: { what: string; label?: string; onDelete: () => Back | Promise<Back> }) {
  const [sure, setSure] = useState(0)
  const undoable = useUndo(), leave = useContext(SheetContext)
  useEffect(() => { if (sure) { const t = setTimeout(() => setSure(0), 3000); return () => clearTimeout(t) } }, [sure])
  const tap = (e: React.MouseEvent) => {
    if (!sure) return setSure(Date.now())
    if (Date.now() - sure < 500) return // a double tap is not a yes
    setSure(0)
    void undoable(`${label === 'Remove' ? 'Removed' : 'Deleted'} ${what}`, onDelete, e.currentTarget)
    leave?.() // the message with Undo is behind the open window
  }
  return <button className={sure ? 'danger' : 'quiet'} aria-label={sure ? `Yes, delete ${what}` : `${label} ${what}`} onClick={tap}>{sure ? 'Tap again to confirm' : label}</button>
}

/** Name box with a save button, shared by every tool that saves things. */
export function SaveAs({ label, onSave }: { label: string; onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <form className="saveas" onSubmit={e => { e.preventDefault(); if (name.trim()) { onSave(name.trim()); setName('') } }}>
      <input aria-label={label} placeholder={label} value={name} maxLength={60} onChange={e => setName(e.target.value)} />
      <button disabled={!name.trim()}>Save</button>
    </form>
  )
}

/** The chord playing now. A new one comes up from the line that announced it, which lights up just before (`soon`). */
export const NowChord = ({ name, moving, note, next, soon }: { name: string; moving: boolean; note?: string; next?: string; soon?: boolean }) => (
  <div className="nowchord"><strong key={moving ? name : ''} className={moving ? 'next' : undefined}>{name}</strong><span>{note}{next && <span className={moving && soon ? 'soon' : undefined}>Next: {next}</span>}</span></div>
)

export function useFrame(active: boolean, fn: () => void) {
  const f = useRef(fn)
  f.current = fn
  useEffect(() => {
    if (!active) return
    let id = requestAnimationFrame(function loop() { f.current(); id = requestAnimationFrame(loop) })
    return () => cancelAnimationFrame(id)
  }, [active])
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Progress ring; `value` runs from 0 to 1. */
export function Ring({ value, size, dot, children }: { value: number; size: number; dot?: boolean; children: ReactNode }) {
  const c = size / 2, v = Math.min(1, Math.max(0, value))
  return (
    <div className={dot ? 'ring' : 'ring goal'} style={{ width: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle cx={c} cy={c} r={c - 6} /><circle className="fill"  cx={c} cy={c} r={c - 6} pathLength={100} strokeDasharray="100 200" strokeDashoffset={100 - v * 100} style={{ opacity: v < 0.01 ? 0 : 1 }} />{dot && <circle className="tip" cx={c + (c - 6) * Math.cos(v * 2 * Math.PI)} cy={c + (c - 6) * Math.sin(v * 2 * Math.PI)} r="8" />}</svg>
      <div>{children}</div>
    </div>
  )
}

export function Icon({ d }: { d: string }) { return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg> }
export const PLAY = 'M8 5.500v13l10.500-6.500z', STOP = 'M7 7h10v10H7z'

export function Slider({ label, value, min = 0, max = 100, step = 1, unit = '', disabled, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; unit?: string; disabled?: boolean; onChange: (v: number) => void }) {
  return <label className="slide"><span>{label}<b>{value}{unit}</b></span><input type="range" aria-label={label} aria-valuetext={`${value}${unit}`} min={min} max={max} step={step} value={value} disabled={disabled} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={e => onChange(Number(e.target.value))} /></label>
}

/** Dial you turn by dragging up and down, or with the arrow keys. */
export function Knob({ label, value, min, max, step = 1, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (v: number) => void }) {
  const from = useRef<{ y: number; v: number } | null>(null)
  const f = (value - min) / (max - min), to = (v: number) => onChange(Number(Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(2)))
  const at = (a: number, r: number) => `${32 + r * Math.sin(a)} ${32 - r * Math.cos(a)}`, A = -2.36, a = A + f * 4.72
  return (
    <div className="knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={show}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, v: value } }}
      onPointerMove={e => { if (from.current) to(from.current.v + ((from.current.y - e.clientY) / 140) * (max - min)) }}
      onPointerUp={() => { from.current = null }} onPointerCancel={() => { from.current = null }}
      onKeyDown={e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); to(value + d * step * 2) } }}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path className="rail" d={`M${at(A, 27)} A27 27 0 1 1 ${at(-A, 27)}`} />
        {f > 0.01 && <path className="fill" d={`M${at(A, 27)} A27 27 0 ${f * 4.72 > Math.PI ? 1 : 0} 1 ${at(a, 27)}`} />}
        <circle cx="32" cy="32" r="19" /><path className="hand" d={`M${at(a, 8)} L${at(a, 16)}`} />
      </svg>
    </div>
  )
}

/** Playing the microphone through a speaker squeals, so the first time, ask. */
let wearing = false
export function useHeadphones() {
  const [waiting, setWaiting] = useState<(() => void) | null>(null)
  return {
    ask: (start: () => void) => { if (wearing) start(); else setWaiting(() => start) },
    sheet: waiting && <Sheet title="Wearing headphones?" onClose={() => setWaiting(null)}>
      <p>Without wired headphones, the speaker plays into the microphone and squeals loudly. You don’t need this to be recorded.</p>
      <button className="big" onClick={() => { wearing = true; setWaiting(null); waiting() }}>I’m wearing headphones</button>
      <button className="quiet" onClick={() => setWaiting(null)}>Cancel</button>
    </Sheet>,
  }
}
