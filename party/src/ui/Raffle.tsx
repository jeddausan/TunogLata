import { names, pick, remaining } from '../lib/raffle'
import type { Saved } from '../lib/store'

export function Raffle({ saved, save }: { saved: Saved; save: (part: Partial<Saved>) => void }) {
  const all = names(saved.raffle)
  const drawn = saved.drawn // kept even when the list is edited
  const left = remaining(all, drawn).length
  const winner = drawn.at(-1)
  const draw = () => {
    const name = pick(all, drawn)
    if (name) save({ drawn: [...drawn, name] })
  }
  return (
    <>
      <section className="card center">
        <div aria-live="assertive"><strong className="winner" key={winner}>{winner ?? 'Who will it be?'}</strong></div>
        <button className="main" onClick={draw} disabled={!left}>Draw a name</button>
        <span>{!all.length ? 'Type names below to start.' : left ? `${left} left` : 'Everyone has been drawn.'}</span>
      </section>
      <section className="card">
        <label htmlFor="names">Names, one on each line</label>
        <textarea id="names" rows={8} value={saved.raffle} onChange={e => save({ raffle: e.target.value })} />
      </section>
      {drawn.length > 0 && (
        <section className="card">
          <span>Drawn so far</span>
          <ol>{drawn.map(n => <li key={n}>{n}</li>)}</ol>
          <button onClick={() => { if (confirm('Put every name back?')) save({ drawn: [] }) }}>Start over</button>
        </section>
      )}
    </>
  )
}
