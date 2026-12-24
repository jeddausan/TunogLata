import { noteName, octave } from '../lib/music'

export interface Dot { text: string; root?: boolean; faint?: boolean }
const INLAYS = [3, 5, 7, 9, 12, 15, 17, 19, 21]

/** The fretboard, lowest string at the bottom as in tab. `dot` decides what each position shows. */
export function Neck({ notes, frets = 15, lefty, dot, onTap }: { notes: number[]; frets?: number; lefty: boolean; dot: (midi: number, string: number, fret: number) => Dot | null; onTap: (midi: number, string: number, fret: number) => void }) {
  const cols = Array.from({ length: frets + 1 }, (_, f) => f)
  return (
    <div className="neck-scroll" tabIndex={0} aria-label="Fretboard, scrolls sideways" ref={el => { if (el && lefty && !el.dataset.set) { el.dataset.set = '1'; el.scrollLeft = el.scrollWidth } }}>
      <div className={'neck' + (lefty ? ' lefty' : '')} style={{ gridTemplateColumns: `56px repeat(${frets}, 56px)` }}>
        {[...notes].map((open, s) => ({ open, s })).reverse().map(({ open, s }) => cols.map(f => {
          const midi = open + f, d = dot(midi, s, f)
          return (
            <button key={`${s}-${f}`} className={f ? 'fret' : 'fret nut'} style={{ '--gauge': `${1.5 + (notes.length - 1 - s) * 0.9}px`, order: lefty ? frets - f + (notes.length - 1 - s) * (frets + 1) : undefined } as React.CSSProperties}
              aria-label={`String ${notes.length - s}, fret ${f}${d && d.text !== '?' ? `, ${noteName(midi)}${octave(midi)}` : ''}`} onClick={() => onTap(midi, s, f)}>
              {d && <b className={(d.root ? 'root' : '') + (d.faint ? ' faint' : '')}>{d.text}</b>}
            </button>
          )
        }))}
        {cols.map(f => <span key={f} className="fretno" style={{ order: lefty ? 9999 + frets - f : undefined }}>{INLAYS.includes(f) ? (f % 12 === 0 ? `● ${f} ●` : `● ${f}`) : f || ''}</span>)}
      </div>
    </div>
  )
}
