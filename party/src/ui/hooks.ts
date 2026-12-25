import { useEffect, useState } from 'react'
import { fresh, KEY, load, type Saved } from '../lib/store'

export function useSaved() {
  const [saved, set] = useState<Saved>(() => {
    try { return load(localStorage) } catch { return fresh() }
  })
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* private mode: play on without saving */ }
  }, [saved])
  return [saved, (part: Partial<Saved>) => set(s => ({ ...s, ...part }))] as const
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
