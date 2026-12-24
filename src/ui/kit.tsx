import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { AppData } from '../lib/store'

export interface Store { data: AppData; set: (change: Partial<AppData> | ((d: AppData) => Partial<AppData>)) => void; say: (msg: string) => void; go: (page: string) => void }
export const StoreContext = createContext<Store>(null!)
export const useStore = () => useContext(StoreContext)

export function Seg<T extends string | number>({ label, options, value, start, onChange }: { label: string; start?: boolean; options: { id: T; name: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={start ? 'seg new' : 'seg'} role="radiogroup" aria-label={label}>
      {options.map(o => <button key={o.id} role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>{o.name}</button>)}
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
  const r = b.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight
  tapped = new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h)
}, true)

/** With `menu` the panel sits right next to its button; otherwise it is a sheet that grows out of it. */
export function Sheet({ title, menu, onClose, children }: { title: string; menu?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [leaving, setLeaving] = useState(false)
  const [from] = useState(tapped)
  const place = (): React.CSSProperties => {
    if (!menu || !from) return {}
    const w = document.documentElement.clientWidth, h = innerHeight, width = Math.min(w - 32, Math.max(from.width, 400))
    const left = Math.min(w - 16 - width, Math.max(16, from.left + width > w - 16 ? from.right - width : from.left))
    const below = h - from.bottom - 24, above = from.top - 24
    return below >= 320 || below >= above ? { left, width, top: from.bottom + 8, maxHeight: below } : { left, width, top: 'auto', bottom: h - from.top + 8, maxHeight: above }
  }
  const [spot, setSpot] = useState(place)
  useLayoutEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    if (from) {
      // Measured without the opening animation, which starts smaller.
      const box = { left: d.offsetLeft, top: d.offsetTop }
      d.style.setProperty('--ox', `${from.left + from.width / 2 - box.left}px`)
      d.style.setProperty('--oy', `${from.top + from.height / 2 - box.top}px`)
    }
    // The button may have moved after the phone is turned, so use the full space then.
    const turn = () => menu && setSpot({ left: 16, top: 80, width: document.documentElement.clientWidth - 32, maxHeight: innerHeight - 96 })
    addEventListener('orientationchange', turn)
    return () => removeEventListener('orientationchange', turn)
  }, [from, menu])
  const close = () => { if (leaving) return; setLeaving(true); setTimeout(onClose, 200) }
  return (
    <dialog ref={ref} style={spot} className={(menu ? 'menu' : '') + (leaving ? ' leaving' : '')} aria-label={title} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === ref.current) close() }}>
      <div className="sheet">
        <header><h2>{title}</h2><button onClick={close}>Close</button></header>
        {children}
      </div>
    </dialog>
  )
}

/** A delete button that asks once more before it acts. */
export function Delete({ what, label = 'Delete', onDelete }: { what: string; label?: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (sure) { const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t) } }, [sure])
  return <button className={sure ? 'danger' : 'quiet'} aria-label={sure ? `Yes, delete ${what}` : `${label} ${what}`} onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? 'Tap again to confirm' : label}</button>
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
