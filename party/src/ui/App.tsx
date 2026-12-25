import { countdown } from '../lib/countdown'
import { codeFromHash } from '../lib/bingo'
import { Host, Player } from './Bingo'
import { Charades } from './Charades'
import { Midnight } from './Midnight'
import { Raffle } from './Raffle'
import { useHash, useNow, useSaved } from './hooks'

export function App() {
  const [page, arg] = useHash()
  const [saved, save] = useSaved()
  const code = codeFromHash(arg ?? '')
  const titles: Record<string, string> = { bingo: 'Bingo', card: 'Your card', charades: 'Charades', raffle: 'Raffle', midnight: 'Midnight' }
  const title = titles[page]
  return (
    <>
      <header>
        {title ? <a className="back" href="#">‹ Home</a> : <span />}
        <h1>{title ?? 'Salubong'}</h1>
      </header>
      <main>
        {page === 'bingo' ? <Host saved={saved} save={save} />
          : page === 'card' && code ? <Player key={code} code={code} saved={saved} save={save} />
          : page === 'charades' ? <Charades />
          : page === 'raffle' ? <Raffle saved={saved} save={save} />
          : page === 'midnight' ? <Midnight />
          : <Home />}
      </main>
    </>
  )
}

function Home() {
  const c = countdown(useNow())
  return (
    <>
      <a className="card clock" href="#midnight">
        {c.newYear ? <strong>Happy New Year {c.year}!</strong> : (
          <>
            <span>Until {c.year}</span>
            <strong>{c.days}d {c.hours}h {c.minutes}m {c.seconds}s</strong>
          </>
        )}
        <span>Open the midnight screen</span>
      </a>
      <nav>
        <a className="card" href="#bingo"><strong>Bingo</strong><span>This phone calls the numbers</span></a>
        <a className="card" href="#charades"><strong>Charades</strong><span>Guess the word on your forehead</span></a>
        <a className="card" href="#raffle"><strong>Raffle</strong><span>Draw names, one at a time</span></a>
      </nav>
    </>
  )
}
