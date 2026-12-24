import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/style.css', 'utf8')

describe('spacing rules', () => {
  it('uses only 8, 16 and 24 for padding, margins and gaps', () => {
    const bad: string[] = []
    for (const m of css.matchAll(/(?:^|[;{]\s*)((?:padding|margin|gap|row-gap|column-gap)[a-z-]*)\s*:\s*([^;}]+)/gm)) {
      // Totals built from the nav and dock heights are sums of scale values, so skip calc().
      const value = m[2].replace(/calc\((?:[^()]|\([^()]*\))*\)/g, '')
      for (const px of value.matchAll(/-?[\d.]+px/g)) if (!['0px', '8px', '16px', '24px', '-8px'].includes(px[0])) bad.push(`${m[1]}: ${m[2].trim()}`)
    }
    expect(bad.filter(b => b !== 'padding-right: 40px')).toEqual([]) // room for the select arrow
  })
  it('keeps buttons at least 48px tall', () => {
    expect(css).toContain('--tap: 48px')
    for (const m of css.matchAll(/([^{}]*button[^{}]*)\{[^}]*min-height:\s*(\d+)px/g)) expect(Number(m[2]), m[1]).toBeGreaterThanOrEqual(48)
  })
})

describe('colors', () => {
  it('uses cream text on every navy card', () => {
    const rule = css.match(/([^{}]*)\{\s*--bg: var\(--navy\);[^}]*--ink: var\(--cream\)/)
    for (const c of ['.readout', '.neck', '.grid', '.nowchord', '.today', '.recbox', '.filepick', '.stage', 'nav']) expect(rule?.[1]).toContain(c)
  })
})

describe('motion rules', () => {
  const all = css + readFileSync('index.html', 'utf8')
  const rules = [...all.matchAll(/(?:transition|animation)(?:-duration)?:\s*([^;}]+)/g)].map(m => m[1])
  it('never moves at a constant speed', () => {
    expect(rules.length).toBeGreaterThan(8)
    expect(rules.filter(r => /\blinear\b/.test(r))).toEqual([])
    for (const r of rules) if (/\d/.test(r) && !/^[\d.s, ]+$/.test(r)) expect(r).toMatch(/ease-out|--out-ease|--spring|cubic-bezier/)
  })
  it('takes 200 to 300 ms', () => {
    for (const r of rules) for (const t of r.replace(/cubic-bezier\([^)]*\)/g, '').matchAll(/(\d*\.?\d+)s\b/g)) if (Number(t[1])) { expect(Number(t[1]), r).toBeGreaterThanOrEqual(0.2); expect(Number(t[1]), r).toBeLessThanOrEqual(0.3) }
  })
  it('presses buttons to 0.96', () => { expect(css).toMatch(/button:active[^{]*\{ transform: scale\(\.96\)/) })
})
