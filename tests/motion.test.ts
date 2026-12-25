import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { landed } from '../src/lib/music'
import { beatName, type Click } from '../src/lib/rhythm'
import { coming, parseProgression } from '../src/lib/theory'

const css = readFileSync('src/style.css', 'utf8')
const frames = Object.fromEntries([...css.matchAll(/@keyframes ([\w-]+) \{(.*)\}/g)].map(m => [m[1], m[2]]))

describe('animations', () => {
  it('all exist, and none has a speed without a movement', () => {
    const used = [...css.matchAll(/animation(?:-name)?: ([a-z]+)\b/g)].map(m => m[1]).filter(n => n !== 'none')
    expect(used.filter(n => !frames[n])).toEqual([])
    const screens = readdirSync('src/ui').map(f => readFileSync(`src/ui/${f}`, 'utf8')).join('')
    expect(screens).not.toMatch(/animationDuration/)
  })
  it('move only what the graphics chip can move, so the sound is never disturbed', () => {
    for (const [n, f] of Object.entries(frames)) expect([...f.matchAll(/([a-z-]+): /g)].map(m => m[1]).filter(p => p !== 'transform' && p !== 'opacity'), n).toEqual([])
  })
  it('slide a full-width pop-up in and out along the same path', () => {
    expect(frames.up).toContain('translateY(100%)')
    expect(css).toMatch(/dialog\.leaving:not\(\.menu, \.stage\) \{[^}]*translateY\(100%\)/)
  })
  it('open a pop-up at once, not in line with the list of the page it is in', () => {
    // Without these the page's own rules win, because they are more specific.
    expect(css).toMatch(/\.page > :not\(\.dock\):not\(\.col\):not\(dialog\),/)
    expect(css).toMatch(/:root dialog\[open\] \{ animation: grow/); expect(css).toMatch(/dialog\.stage\[open\] \{[^}]*animation: none/)
  })
  it('pop a sounding step, slide the chosen tab, grow the week and fade the message out', () => {
    expect(css).toMatch(/\.gridrow \.now\[aria-pressed=true\] \{[^}]*animation: pop/)
    expect(css).toMatch(/\.seg \[aria-checked=true\]::before \{[^}]*animation: slide/)
    expect(css).toMatch(/\.week i \{[^}]*animation: bar/)
    expect(css).toMatch(/\.toast\.gone \{[^}]*opacity: 0; transition: opacity/)
  })
  it('hit harder on an accent, and not at all on a beat that is off', () => {
    const size = (l: string) => Number(css.match(new RegExp(`\\.${l}\\.hit[^{]*\\{ --hit: ([\\d.]+)`))?.[1])
    expect(size('lv2')).toBeGreaterThan(size('lv1')); expect(size('lv1')).toBeGreaterThan(1)
    expect(css).toMatch(/\.lv0\.hit[^{]*::after \{ content: none/)
  })
})

describe('the beat a light is on', () => {
  const click = (c: Partial<Click>): Click => ({ time: 5, bar: 2, beat: 1, sub: 0, level: 1, silent: false, bpm: 100, ...c })
  it('changes on each beat of its own tempo', () => {
    expect(beatName(null, 120, 0)).toBe(beatName(null, 120, 499)); expect(beatName(null, 120, 499)).not.toBe(beatName(null, 120, 500))
  })
  it('follows the metronome when it runs at the same tempo, and not at another', () => {
    expect(beatName(click({}), 100, 0)).toBe(beatName(click({}), 100, 900))
    expect(beatName(click({ bpm: 90 }), 100, 0)).toBe(beatName(null, 100, 0))
  })
  it('ignores the clicks inside a beat, but tells one bar from the next', () => {
    expect(beatName(click({ sub: 1, time: 5.3 }), 100, 0)).toBe(beatName(click({}), 100, 0))
    expect(beatName(click({ bar: 3 }), 100, 0)).not.toBe(beatName(click({}), 100, 0))
  })
})

describe('a string reaching its note', () => {
  it('counts once while the pitch wobbles around the edge', () => {
    expect(landed(null, 1, 12)).toBe(null)
    let on = landed(null, 1, 3); expect(on).toBe(1)
    for (const c of [5, 3, -6, 2, 9]) on = landed(on, 1, c)
    expect(on).toBe(1)
  })
  it('can count again after it was clearly out, or on another string', () => {
    expect(landed(1, 1, 15)).toBe(null); expect(landed(1, 2, 0)).toBe(2); expect(landed(1, 2, 20)).toBe(null); expect(landed(1, null, 0)).toBe(null)
  })
})

describe('the chord that is coming', () => {
  const bars = parseProgression('| Am | F G | G |').bars
  it('is named with the steps left until it', () => {
    expect(coming(bars, 0, 0)).toMatchObject({ chord: { name: 'F' }, steps: 16 })
    expect(coming(bars, 1, 6)).toMatchObject({ chord: { name: 'G' }, steps: 2 })
    expect(coming(bars, 2, 12)).toMatchObject({ chord: { name: 'Am' }, steps: 4 })
  })
})
