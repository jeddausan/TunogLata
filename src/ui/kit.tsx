import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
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

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
      <div className="sheet">
        <header><h2>{title}</h2><button onClick={onClose}>Close</button></header>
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
