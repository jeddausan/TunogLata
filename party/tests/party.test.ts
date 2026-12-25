import { expect, test } from 'vitest'
import { countdown } from '../src/lib/countdown'
import { names, pick } from '../src/lib/raffle'
import { DECKS } from '../src/lib/charades'
import { secondsLeft } from '../src/lib/countdown'
import { shuffle } from '../src/lib/random'
import { load } from '../src/lib/store'

test('counts down to the next local New Year', () => {
  expect(countdown(new Date(2026, 11, 30, 22, 59, 58))).toEqual({ newYear: false, year: 2027, days: 1, hours: 1, minutes: 0, seconds: 2 })
})
test('1 January is the greeting, not another year of waiting', () => {
  expect(countdown(new Date(2027, 0, 1, 9)).newYear).toBe(true)
  expect(countdown(new Date(2027, 0, 1, 9)).year).toBe(2027)
})
test('raffle names drop blank lines and repeats', () => {
  expect(names(' Ana \n\nben\nAna\nBen\n')).toEqual(['Ana', 'ben'])
})
test('raffle never draws a name twice and ends with null', () => {
  expect(pick(['Ana', 'Ben'], ['Ana'], () => 0)).toBe('Ben')
  expect(pick(['Ana'], ['Ana'], () => 0)).toBe(null)
})
test('charades time comes from the end time', () => {
  expect(secondsLeft(61_000, 1_000)).toBe(60)
  expect(secondsLeft(61_000, 90_000)).toBe(0)
})
test('shuffle keeps every word', () => {
  const words = Object.values(DECKS)[0]
  expect([...shuffle(words, () => 0.3)].sort()).toEqual([...words].sort())
})
test('broken or blocked storage gives a fresh state', () => {
  const broken = { getItem: () => '{oops' }
  const blocked = { getItem: () => { throw new Error('blocked') } }
  const wrong = { getItem: () => '{"raffle":5,"called":["x",3,3,99],"marks":null}' }
  for (const s of [broken, blocked]) expect(load(s).called).toEqual([])
  expect(load(wrong).called).toEqual([3])
  expect(load(wrong).raffle).toBe('')
})
