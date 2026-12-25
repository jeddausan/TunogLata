import type { Project } from './multi'
import { protect, worthKeeping } from './storage'

/** Recordings and practice songs are kept on the device in IndexedDB. */
export interface Take { id: string; name: string; date: number; secs: number; blob: Blob; band?: boolean }
export interface Track { id: string; name: string; date: number; blob: Blob }

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('tunoglata', 2)
    r.onupgradeneeded = () => { for (const s of ['takes', 'tracks', 'projects']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open()
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), r = f(tx.objectStore(store))
    tx.oncomplete = () => { db.close(); ok(r.result as T) }
    tx.onerror = tx.onabort = () => { db.close(); no(tx.error) }
  })
}
export const files = <T extends { id: string; date: number }>(store: 'takes' | 'tracks' | 'projects') => ({
  all: async () => (await run<T[]>(store, 'readonly', s => s.getAll())).sort((a, b) => b.date - a.date),
  put: async (x: T) => {
    await run<void>(store, 'readwrite', s => s.put(x))
    if (worthKeeping(x)) void protect() // not awaited: a browser question must not hold up the save
  },
  remove: (id: string) => run<void>(store, 'readwrite', s => s.delete(id)),
})
/** Projects, over a connection that is already open: a page that is closing has no time to open one. */
export async function readyProjects() {
  const db = await open()
  db.onversionchange = () => db.close()
  return {
    put: (x: Project) => new Promise<void>((ok, no) => {
      const tx = db.transaction('projects', 'readwrite')
      tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error)
      tx.objectStore('projects').put(x); tx.commit?.()
    }),
    close: () => db.close(), // waits for a save that has begun
  }
}
export const takes = files<Take>('takes')
export const tracks = files<Track>('tracks')
export const projects = files<Project>('projects')

export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const claude = (window as any).claude
  if (claude?.use) {
    const downloads = await claude.use('downloads')
    if (!downloads) return false
    try { await downloads.save({ filename, data }); return true } catch { return false }
  }
  const url = URL.createObjectURL(data)
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return true
}
