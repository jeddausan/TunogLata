/** Asks the browser not to clear what is saved on the device when space runs low. */
const storage = () => (typeof navigator === 'undefined' ? undefined : navigator.storage)

export async function protect(): Promise<void> {
  try {
    const s = storage()
    if (s?.persist && !(await s.persisted())) await s.persist()
  } catch { /* not allowed here; saving still works */ }
}

/** null where the browser cannot say or cannot protect anything. */
export async function storageInfo(): Promise<{ used: number; kept: boolean } | null> {
  try {
    const s = storage()
    if (!s?.persist || !s.estimate) return null
    return { kept: await s.persisted(), used: (await s.estimate()).usage ?? 0 }
  } catch { return null }
}

/** A multitrack project with nothing recorded is not worth a permission question. */
export const worthKeeping = (x: object) => !('tracks' in x) || (x.tracks as unknown[]).length > 0

export const sizeText = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes > 0 && bytes < 5e5 ? 'under 1 MB' : `${Math.round(bytes / 1e6)} MB`
