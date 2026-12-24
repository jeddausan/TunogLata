import { useEffect } from 'react'

/** Keeps the screen on while `active`, and asks again after the app returns to the front. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let done = false
    const get = async () => {
      if (document.visibilityState !== 'visible') return
      try { const l = await navigator.wakeLock.request('screen'); if (done) void l.release(); else lock = l } catch { /* low battery or blocked */ }
    }
    void get()
    document.addEventListener('visibilitychange', get)
    return () => { done = true; document.removeEventListener('visibilitychange', get); void lock?.release() }
  }, [active])
}
