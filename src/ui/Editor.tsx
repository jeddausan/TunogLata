/** Tools for changing a recording: cut a part, fade it, shape one track's sound and line it up. */
import { useState } from 'react'
import { SOUNDS, fadeIn, fadeOut, gain, gate, keep, silence, type Clip } from '../lib/edit'
import { stamp, type Track } from '../lib/multi'
import { Pick, Slider, Stepper, Toggle } from './kit'

export interface Range { from: number; to: number }
interface Props {
  tracks: Track[]; length: number; range: Range
  onRange: (r: Range) => void
  /** Change the chosen tracks' sound. `trim` also moves the recording to begin where the kept part does. */
  onSound: (ids: string[], f: (c: Clip, rate: number) => Clip | null, trim?: number) => void
  onTrack: (ids: string[], c: Partial<Track>) => void
  onPlay: () => void; onUndo: (() => void) | null
  /** Record over only the chosen part of one track. */
  onRedo: (id: string, part: Range) => void
  busy: boolean; status: string
}

export function Editor({ tracks, length, range, onRange, onSound, onTrack, onPlay, onUndo, onRedo, busy, status }: Props) {
  const [which, setWhich] = useState('all')
  const one = tracks.find(t => t.id === which) ?? (tracks.length === 1 ? tracks[0] : undefined)
  const ids = one ? [one.id] : tracks.map(t => t.id)
  const max = Math.round(length * 10) / 10, from = Math.min(range.from, max), to = Math.min(range.to, max)
  const apply = (f: (c: Clip, from: number, to: number, rate: number) => Clip | null, trim?: number) => onSound(ids, (c, r) => f(c, from, to >= max ? 1e9 : to, r), trim)
  const none = to - from < 0.05
  // With all tracks chosen, the controls show the first one's settings and change every track.
  const t = one ?? tracks[0], set = (c: Partial<Track>) => onTrack(ids, c)
  const preset = Object.entries(SOUNDS).find(([, s]) => Object.entries(s).every(([k, v]) => (t?.[k as keyof typeof s] ?? (k === 'lowcut' ? false : 0)) === v))?.[0]
  return (
    <fieldset className="card editor" disabled={busy}>
      <strong>Edit recording</strong>
      <Pick label="What to edit" value={one?.id ?? 'all'} onChange={setWhich}>
        {tracks.length > 1 && <option value="all">All tracks</option>}
        {tracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </Pick>
      <h3>Cut and fade</h3>
      <Slider label="From" unit="s" min={0} max={max} step={0.1} value={from} onChange={v => onRange({ from: Math.round(v * 10) / 10, to: Math.max(to, v) })} />
      <Slider label="To" unit="s" min={0} max={max} step={0.1} value={to} onChange={v => onRange({ from: Math.min(from, v), to: Math.round(v * 10) / 10 })} />
      <p className="hint">Chosen part: {stamp(from)} to {stamp(to)}</p>
      <div className="grid2">
        <button disabled={none} onClick={onPlay}>Play this part</button>
        <button disabled={!onUndo} onClick={() => onUndo?.()}>Undo</button>
        <button disabled={none} onClick={() => apply(keep, one ? undefined : from)}>Keep only this</button>
        <button disabled={none} onClick={() => apply(silence)}>Silence this</button>
        <button disabled={none} onClick={() => apply(fadeIn)}>Fade in</button>
        <button disabled={none} onClick={() => apply(fadeOut)}>Fade out</button>
        <button disabled={none} onClick={() => apply((c, a, z, r) => gain(c, a, z, r, 1.5))}>Louder</button>
        <button disabled={none} onClick={() => apply((c, a, z, r) => gain(c, a, z, r, 1 / 1.5))}>Quieter</button>
        <button disabled={none} onClick={() => apply(gate)}>Remove noise</button>
      </div>
      <h3>Redo</h3>
      <button disabled={!one || to - from < 0.3} onClick={() => onRedo(one!.id, { from, to })}>Redo the chosen part</button>
      <p className="hint" role="status">{status || (one ? 'You hear the music just before the part, then play. Only that part is replaced. Use headphones.' : 'Pick one track above to redo a part of it.')}</p>
      <h3>Sound</h3>
      <Pick label="Preset" value={preset ?? 'Your own'} onChange={v => { if (v in SOUNDS) set(SOUNDS[v as keyof typeof SOUNDS]) }}>
        {!preset && <option>Your own</option>}
        {Object.keys(SOUNDS).map(n => <option key={n}>{n}</option>)}
      </Pick>
      <div className="sliders">
      <Slider label="Compressor" unit="%" step={5} value={t?.comp ?? 0} onChange={comp => set({ comp })} />
      <Slider label="Reverb" unit="%" step={5} value={t?.reverb ?? 0} onChange={reverb => set({ reverb })} />
      <Slider label="Echo" unit="%" step={5} value={t?.echo ?? 0} onChange={echo => set({ echo })} />
      <Slider label="Bass" unit=" dB" min={-12} max={12} value={t?.bass ?? 0} onChange={bass => set({ bass })} />
      <Slider label="Mid" unit=" dB" min={-12} max={12} value={t?.mid ?? 0} onChange={mid => set({ mid })} />
      <Slider label="Treble" unit=" dB" min={-12} max={12} value={t?.treble ?? 0} onChange={treble => set({ treble })} />
      <Toggle label="Cut low rumble" on={!!t?.lowcut} onChange={lowcut => set({ lowcut })} />
      <Slider label="Pan, left to right" min={-100} max={100} step={10} value={t?.pan ?? 0} onChange={pan => set({ pan })} />
      </div>
      {one ? <Stepper label="Move in time" unit=" ms" min={0} max={Math.ceil(length * 1000) + 5000} step={10} value={Math.round(one.start * 1000)} onChange={ms => set({ start: ms / 1000 })} />
        : <p className="hint">Pick one track above to move it in time.</p>}
      <p className="hint">Sound settings keep your recording as it was: choose Original to remove them. Save mix includes them.</p>
    </fieldset>
  )
}
