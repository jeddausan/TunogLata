import { expect, test } from 'vitest'
import { cardFor, cleanCode, drawOrder, hasBingo, winningNumbers } from '../src/lib/bingo'

const inRange = (col: number[], i: number) => col.every(n => n === 0 || (n > i * 15 && n <= (i + 1) * 15))

test('a card has five columns in their ranges, a free centre and no repeats', () => {
  const card = cardFor('STAR', 7)
  expect(card).toHaveLength(5)
  card.forEach((col, i) => { expect(col).toHaveLength(5); expect(inRange(col, i)).toBe(true) })
  expect(card[2][2]).toBe(0)
  expect(new Set(card.flat()).size).toBe(25)
})

test('the same game and card number always give the same card', () => {
  expect(cardFor(' st ar ', 7)).toEqual(cardFor('STAR', 7))
  expect(cardFor('STAR', 8)).not.toEqual(cardFor('STAR', 7))
  expect(cardFor('MOON', 7)).not.toEqual(cardFor('STAR', 7))
})

test('codes are cleaned', () => expect(cleanCode(' ab-12 !')).toBe('AB12'))

test('the draw order holds 1 to 75 once', () => {
  const order = drawOrder(() => 0.42)
  expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 75 }, (_, i) => i + 1))
})

test('a full column, row or diagonal wins, using the free centre', () => {
  const card = cardFor('STAR', 1)
  const column = card[0]
  const row = card.map(c => c[2]).filter(n => n)
  const diagonal = card.map((c, i) => c[i]).filter(n => n)
  expect(hasBingo(card, column)).toBe(true)
  expect(hasBingo(card, row)).toBe(true)
  expect(hasBingo(card, diagonal)).toBe(true)
  expect(hasBingo(card, column.slice(1))).toBe(false)
  expect(winningNumbers(card, column)).toEqual(column)
})
