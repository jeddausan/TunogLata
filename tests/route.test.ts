import { describe, expect, it } from 'vitest'
import { fromHash, titleOf, toHash } from '../src/lib/route'

const tools = [{ id: 'home', name: 'Home' }, { id: 'tuner', name: 'Tuner' }, { id: 'songs', name: 'Songs', subs: [{ id: 'play', name: 'Play along' }, { id: 'book', name: 'Songbook' }] }]

describe('addresses for screens', () => {
  it('brings every screen back after a refresh', () => {
    for (const [page, sub] of [['home', ''], ['tuner', ''], ['songs', 'book']]) expect(fromHash(toHash(page, sub), tools)).toEqual({ page, sub })
  })
  it('keeps the plain address for Home', () => { expect(toHash('home', '')).toBe('') })
  it('opens the first part when the address names only the tool', () => { expect(fromHash('#songs', tools)).toEqual({ page: 'songs', sub: 'play' }) })
  it('opens Home for an address it does not know', () => {
    for (const bad of ['#nope', '#constructor', '#songs/nope/x', '#%E0%A4%A']) expect(['home', 'songs']).toContain(fromHash(bad, tools).page)
    expect(fromHash('#nope', tools)).toEqual({ page: 'home', sub: '' })
    expect(fromHash('#songs/nope', tools)).toEqual({ page: 'songs', sub: 'play' })
  })
  it('names the browser tab after the screen', () => {
    expect(titleOf('home', '', tools)).toBe('KLÉVO')
    expect(titleOf('tuner', '', tools)).toBe('Tuner | KLÉVO')
    expect(titleOf('songs', 'book', tools)).toBe('Songbook | KLÉVO')
  })
})
