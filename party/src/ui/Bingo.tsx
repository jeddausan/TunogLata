import { useEffect, useState } from 'react'
import { cardFor, cleanCode, drawOrder, hasBingo, LETTERS, letterFor, winningNumbers } from '../lib/bingo'
import type { Saved } from '../lib/store'
import { useAwake } from './hooks'

type Props = { saved: Saved; save: (part: Partial<Saved>) => void }

const newCode = () => cleanCode(Math.random().toString(36).slice(2, 6).padEnd(4, 'X'))

function Grid({ card, lit, toggle }: { card: number[][]; lit: number[]; toggle?: (n: number) => void }) {
  return (
    <div className="bingo">
      {LETTERS.map(l => <b key={l}>{l}</b>)}
      {[0, 1, 2, 3, 4].flatMap(r => card.map((col, c) => {
        const n = col[r]
        const on = n === 0 || lit.includes(n)
        return (
          <button key={`${c}-${r}`} className={on ? 'on' : ''} disabled={!toggle || n === 0}
            aria-pressed={on} onClick={() => toggle?.(n)}>
            {n === 0 ? '★' : n}
          </button>
        )
      }))}
    </div>
  )
}

export function Host({ saved, save }: Props) {
  useAwake()
  const [check, setCheck] = useState('')
  const [join, setJoin] = useState('')
  const [copied, setCopied] = useState('')
  const { game, order, called } = saved
  const last = called.at(-1)

  const start = () => {
    if (called.length && !confirm('Start a new game? The called numbers will be cleared, and players need the new link.')) return
    save({ game: newCode(), order: drawOrder(), called: [] })
    setCheck(''); setCopied('')
  }
  useEffect(() => { if (!game || order.length !== 75) start() }, [])

  const next = () => {
    const n = order.find(n => !called.includes(n))
    if (n) save({ called: [...called, n] })
  }
  const link = `${location.href.split('#')[0]}#card/${game}`
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Salubong Bingo', url: link })
      else { await navigator.clipboard.writeText(link); setCopied('Link copied. Send it to the players.') }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setCopied(`Could not share. Players can open Bingo and type ${game}.`)
    }
  }
  const number = Number(check)
  const valid = Number.isInteger(number) && number >= 100 && number <= 999
  const checked = valid ? cardFor(game, number) : null

  return (
    <>
      <section className="card center">
        <span>Game code</span>
        <strong className="code">{game}</strong>
        <button onClick={share}>Send link to players</button>
        {copied && <p role="status">{copied}</p>}
      </section>
      <section className="card center">
        <div className="ball" key={last} aria-live="assertive">
          {last ? <><small>{letterFor(last)}</small>{last}</> : '?'}
        </div>
        <button className="main" onClick={next} disabled={called.length === 75}>
          {called.length === 75 ? 'All numbers called' : 'Call next number'}
        </button>
        <span>{called.length} of 75 called</span>
      </section>
      <section className="card board" aria-label="Called numbers">
        {LETTERS.map((l, i) => (
          <div key={l}>
            <b>{l}</b>
            {Array.from({ length: 15 }, (_, j) => i * 15 + j + 1).map(n =>
              <i key={n} className={called.includes(n) ? 'on' : ''}>{n}</i>)}
          </div>
        ))}
      </section>
      <section className="card">
        <label htmlFor="check">Someone shouted Bingo? Type their card number.</label>
        <input id="check" inputMode="numeric" maxLength={3} value={check} onChange={e => setCheck(e.target.value)} />
        {checked && (
          <>
            <p role="status" className={hasBingo(checked, called) ? 'good' : 'bad'}>
              {hasBingo(checked, called) ? `Bingo! Card ${number} wins.` : `Not yet. Card ${number} has no full line.`}
            </p>
            <Grid card={checked} lit={winningNumbers(checked, called) ?? called} />
          </>
        )}
      </section>
      <section className="card">
        <label htmlFor="join">Joining another game? Type its code.</label>
        <input id="join" autoCapitalize="characters" value={join} onChange={e => setJoin(cleanCode(e.target.value))} />
        <button disabled={!join} onClick={() => { location.hash = `card/${join}` }}>Get my card</button>
      </section>
      <button onClick={start}>New game</button>
    </>
  )
}

export function Player({ code, saved, save }: Props & { code: string }) {
  useAwake()
  const [spare] = useState(() => 100 + Math.floor(Math.random() * 900))
  const number = saved.cards[code] ?? spare
  useEffect(() => { if (saved.cards[code] === undefined) save({ cards: { ...saved.cards, [code]: spare } }) }, [])
  const key = `${code}-${number}`
  const marks = saved.marks[key] ?? []
  const card = cardFor(code, number)
  const toggle = (n: number) => save({
    marks: { ...saved.marks, [key]: marks.includes(n) ? marks.filter(m => m !== n) : [...marks, n] },
  })
  return (
    <section className="card center">
      <span>Game {code} · your card number</span>
      <strong className="code">{number}</strong>
      <Grid card={card} lit={marks} toggle={toggle} />
      <p role="status" className="good">
        {hasBingo(card, marks) ? `Shout Bingo! Tell the host: card ${number}.` : ''}
      </p>
      <span>Tap a number when the host calls it.</span>
    </section>
  )
}
