import { useEffect, useState } from 'react'
import { ORANGE_HUE } from '../lib/accent'
import { projects, takes, tracks } from '../lib/files'
import { protect, sizeText, storageInfo, worthKeeping } from '../lib/storage'
import { parseBackup, saveBackup } from '../lib/store'
import { Sheet, Stepper, Toggle, useStore } from './kit'

declare const __VERSION__: string

export function Settings({ onClose, install }: { onClose: () => void; install: (() => void) | null }) {
  const { data, set, say } = useStore()
  const [error, setError] = useState('')
  const [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  const [space, setSpace] = useState<Awaited<ReturnType<typeof storageInfo>>>(null)
  useEffect(() => {
    let open = true
    const read = async () => { const info = await storageInfo(); if (open) setSpace(info) }
    void (async () => {
      await read()
      // Covers files saved before the app started asking.
      const saved = (await Promise.all([takes.all(), tracks.all(), projects.all()])).flat()
      if (saved.some(worthKeeping)) { await protect(); await read() }
    })().catch(() => {})
    return () => { open = false }
  }, [])
  return (
    <Sheet menu title="Settings" onClose={onClose}>
      {!standalone && <div className="group"><h3>Install on your phone</h3>{install ? <button className="big" onClick={install}>Install TunogLata</button>
        : ios ? <p>In Safari, tap the Share button, then “Add to Home Screen”.</p> : <p>Android: open the Chrome menu, then “Install app” or “Add to Home screen”. iPhone: in Safari, tap Share, then “Add to Home Screen”.</p>}</div>}
      <div className="group"><h3>Sound and neck</h3>
        <Stepper label="Concert pitch (A)" unit=" Hz" value={data.a4} min={415} max={466} onChange={a4 => set({ a4 })} />
        <Toggle label="Left-handed neck" on={data.lefty} onChange={lefty => set({ lefty })} /></div>
      <div className="group"><h3>Color</h3>
        <label className="slide hue"><span>Accent color</span><input type="range" aria-label="Accent color" min={0} max={359} value={data.accent ?? ORANGE_HUE} onChange={e => set({ accent: Number(e.target.value) })} /></label>
        {data.accent !== null && <button onClick={() => set({ accent: null })}>Back to orange</button>}</div>
      <div className="group"><h3>Launch animation</h3>
        {matchMedia('(prefers-reduced-motion: reduce)').matches && <p>Reduce Motion is on in your phone’s Accessibility settings, so the logo stays still.</p>}
        <button onClick={() => { try { sessionStorage.removeItem('quiet') } catch { /* nothing to clear */ } location.reload() }}>Play it now</button>
      </div>
      <div className="group"><h3>Backup</h3>
        <p>Everything is stored only on this device. A backup holds your settings, tunings, grooves, songs, setlists and practice history. It does not hold recordings or audio files.</p>
        <div className="btns"><button onClick={async () => { if (!(await saveBackup(data))) say('The backup was not saved.') }}>Save backup</button>
          <label className="btn">Restore backup<input type="file" accept=".json,application/json" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setPending(parseBackup(await f.text())); setError('') } catch { setError('That file is not a TunogLata backup.') } }} /></label></div>
        {pending && <><p>Replace everything here with the backup? It has {pending.songs.length} songs and {pending.grooves.length} grooves.</p><div className="btns"><button className="danger" onClick={() => { set(pending); setPending(null); say('Backup restored') }}>Replace</button><button onClick={() => setPending(null)}>Cancel</button></div></>}
        {error && <p className="error" role="alert">{error}</p>}</div>
      {space && <div className="group"><h3>Storage</h3>
        <p>TunogLata is using {sizeText(space.used)} on this device.</p>
        {space.kept ? <p>Protected: your browser won’t clear it to make space.</p>
          : <p>Not protected: your browser may clear it when space runs low. {standalone ? 'Use “Save file” on recordings you care about.' : 'Installing the app helps. On iPhone the installed app starts empty, so use “Save file” on your recordings first.'}</p>}</div>}
      <div className="group about"><img src="./mark.png" alt="" width={56} /><strong>TunogLata</strong><p>Developed by <b>Jed Dausan</b></p><p className="hint">Version {__VERSION__}</p></div>
    </Sheet>
  )
}
