import { expect, test } from 'vitest'
import { cardNumber, codeFromHash, isCardNumber } from '../src/lib/bingo'
import { secondsLeft } from '../src/lib/countdown'
import { pick } from '../src/lib/raffle'
import { fresh, KEY, update } from '../src/lib/store'

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

test('an older tab does not erase what a newer tab saved', () => {
  const store = memory()
  const old = fresh()
  update(store, fresh(), { cards: { STAR: 51234 } })
  const after = update(store, old, { raffle: 'Ana' })
  expect(after.cards).toEqual({ STAR: 51234 })
  expect(JSON.parse(store.getItem(KEY)!).raffle).toBe('Ana')
})
test('blocked storage keeps the game going in memory', () => {
  const fail = () => { throw new Error('blocked') }
  expect(update({ getItem: fail, setItem: fail }, { ...fresh(), raffle: 'Ana' }, { drawn: ['Ana'] }).raffle).toBe('Ana')
})
test('a drawn name stays drawn when its capitals change', () => {
  expect(pick(['ana', 'Ben'], ['Ana'], () => 0)).toBe('Ben')
})
test('card numbers have five digits', () => {
  expect(cardNumber(() => 0)).toBe(10000)
  expect(cardNumber(() => 0.999999)).toBe(99999)
  expect(isCardNumber(10000)).toBe(true)
  expect(isCardNumber(936)).toBe(false)
})
test('an encoded space in a card link is ignored', () => {
  expect(codeFromHash('st%20ar')).toBe('STAR')
  expect(codeFromHash('%E0%A4%A')).toBe('E0A4A')
})
test('a timer never shows more than its length', () => {
  expect(secondsLeft(10_200, 0, 10)).toBe(10)
})
