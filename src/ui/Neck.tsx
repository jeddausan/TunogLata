import { noteName, octave } from '../lib/music'

export interface Dot { text: string; root?: boolean; faint?: boolean; kind?: 'finger' | 'ghost' }
const INLAYS = [3, 5, 7, 9, 12, 15, 17, 19, 21]

/** The fretboard, lowest string at the bottom as in tab. `dot` decides what each position shows. */
export function Neck({ notes, frets = 15, from = 0, upright, lefty, dot, onTap }: { notes: number[]; upright?: boolean; from?: number; frets?: number; lefty: boolean; dot: (midi: number, string: number, fret: number) => Dot | null; onTap: (midi: number, string: number, fret: number) => void }) {
  const cols = Array.from({ length: frets + 1 }, (_, f) => f)
  if (upright) {
    // As if the bass stood in front of you: fret numbers on the left, lowest string first.
    const rows = Array.from({ length: frets + 1 }, (_, i) => from + i)
    const order = notes.map((open, s) => ({ open, s }))
    if (lefty) order.reverse()
    return (
      <div className="neck upright" style={{ gridTemplateColumns: `32px repeat(${notes.length}, 1fr)` }}>
        {rows.map(f => [<span key={`n${f}`} className={'fretno' + (INLAYS.includes(f) ? ' inlay' : '')}>{f}</span>, ...order.map(({ open, s }) => {
          const midi = open + f, d = dot(midi, s, f)
          return (
            <button key={`${s}-${f}`} className={f ? 'fret' : 'fret nut'} style={{ '--gauge': `${1.5 + (notes.length - 1 - s) * 0.9}px` } as React.CSSProperties}
              aria-label={`String ${notes.length - s}, fret ${f}${d ? `, ${noteName(midi)}${octave(midi)}` : ''}`} onClick={() => onTap(midi, s, f)}>
              {d && <b className={(d.root ? 'root ' : '') + (d.kind ?? '') + (d.faint ? ' faint' : '')}>{d.text}</b>}
            </button>
          )
        })])}
      </div>
    )
  }
  return (
    <div className="neck-scroll" tabIndex={0} aria-label="Fretboard, scrolls sideways" ref={el => { if (el && lefty && !el.dataset.set) { el.dataset.set = '1'; el.scrollLeft = el.scrollWidth } }}>
      <div className={'neck' + (lefty ? ' lefty' : '')} style={{ gridTemplateColumns: `48px repeat(${frets}, minmax(48px, 1fr))` }}>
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
