import { useEffect, useState } from 'react'
import { KEY, load, update, type Saved } from '../lib/store'

// Reading `localStorage` itself throws where storage is blocked, so reach it late.
const storage = { getItem: (k: string) => localStorage.getItem(k), setItem: (k: string, v: string) => localStorage.setItem(k, v) }

export function useSaved() {
  const [saved, set] = useState<Saved>(() => load(storage))
  useEffect(() => {
    const other = (e: StorageEvent) => { if (e.key === KEY) set(load(storage)) }
    addEventListener('storage', other)
    return () => removeEventListener('storage', other)
  }, [])
  return [saved, (part: Partial<Saved>) => set(s => update(storage, s, part))] as const
}

export function useHash() {
  const [hash, set] = useState(location.hash)
  useEffect(() => {
    const change = () => { set(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  return hash.slice(1).split('/')
}

export function useNow() {
  const [now, set] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 250)
    return () => clearInterval(id)
  }, [])
  return now
}

/** Keeps the screen on while a game is showing, where the phone allows it. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let gone = false
    const ask = () => {
      navigator.wakeLock?.request('screen').then(l => { if (gone) l.release(); else lock = l }).catch(() => {})
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); lock?.release() }
  }, [])
}
