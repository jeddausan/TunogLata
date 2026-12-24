/** The leader's channels: one for each player, plus band recording. */
import { FX_PRESETS, type Fx } from '../lib/fx'
import { Equalizer } from './Effects'
import { Pick, Sheet, Slider, Toggle } from './kit'

export interface Player { name: string; sound: boolean; record: boolean; fx: Fx; level: number; lag: number | null }

export function BandMixer({ players, sync, onSync, onChange, recording, waiting, onRecord, onSaveNow, onClose, tests, testing, onTest }: {
  players: Record<string, Player>; sync: boolean; onSync: (on: boolean) => void; onChange: (id: string, fx: Fx, level: number) => void
  recording: boolean; waiting: string | null; onRecord: () => void; onSaveNow: () => void; onClose: () => void
  tests: Record<string, string>; testing: boolean; onTest: (id: string) => void
}) {
  const list = Object.entries(players)
  return (
    <Sheet title="Band mixer" onClose={onClose}>
      {waiting !== null
        ? <><p role="status">Getting the tracks from {waiting || 'the others'}…</p><button onClick={onSaveNow}>Save what has arrived</button></>
        : <button className={recording ? 'big live' : 'big'} onClick={onRecord}>{recording ? 'Stop recording' : 'Record everyone'}</button>}
      <p className="hint">Each player records their own instrument. {list.filter(([, p]) => p.record).length} of {list.length} others allow it. Tracks are saved in Songs, Recorder.</p>
      <Toggle label="Keep everyone on my sound" on={sync} onChange={onSync} />
      {!list.length && <p className="hint">No one has joined yet.</p>}
      {list.map(([id, p], i) => {
        const change = (c: Partial<Fx>) => onChange(id, { ...p.fx, on: true, preset: 'Custom', ...c }, p.level)
        return <div className="group" key={id}><h3>{p.name || `Player ${i + 2}`}</h3>
          <button disabled={testing || recording || waiting !== null} onClick={() => onTest(id)}>Test delay</button>
          {tests[id] && <p className="hint" role="status">{tests[id]}</p>}
          {!p.sound ? <p className="hint">Hasn’t allowed changes to their sound. They can switch it on in Settings, Play together.</p> : <>
            <Pick label="Preset" value={FX_PRESETS[p.fx.preset] ? p.fx.preset : 'Custom'} onChange={v => { if (FX_PRESETS[v]) onChange(id, { on: true, preset: v, ...FX_PRESETS[v] }, p.level) }}>
              {!FX_PRESETS[p.fx.preset] && <option value="Custom">Custom</option>}
              {Object.keys(FX_PRESETS).map(n => <option key={n}>{n}</option>)}
            </Pick>
            <Equalizer eq={p.fx.eq} onChange={eq => change({ eq })} />
            <Toggle label="Compressor" on={p.fx.comp.on} onChange={on => change({ comp: { ...p.fx.comp, on } })} />
            <Slider label="Reverb" unit="%" value={p.fx.reverb.on ? p.fx.reverb.mix : 0} step={2} onChange={mix => change({ reverb: { ...p.fx.reverb, on: mix > 0, mix } })} />
            <Slider label="Their listening volume" unit="%" max={200} step={5} value={p.level} onChange={level => onChange(id, p.fx, level)} />
          </>}
        </div>
      })}
    </Sheet>
  )
}
