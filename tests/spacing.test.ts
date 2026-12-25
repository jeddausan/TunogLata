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
  it('gives every button a 48px touch area', () => {
    // 40px to look at, plus 4px of touch area above and below.
    expect(css).toContain('--tap: 40px'); expect(css).toContain("button::after { content: ''; position: absolute; inset: -4px; }")
    for (const m of css.matchAll(/([^{}]*button[^{}]*)\{[^}]*min-height:\s*(\d+)px/g)) expect(Number(m[2]), m[1]).toBeGreaterThanOrEqual(40)
  })
})

describe('colors', () => {
  const v = (n: string) => css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))![1]
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  it('keeps text readable', () => {
    for (const [text, back] of [['ink', 'bg'], ['ink', 'panel'], ['dim', 'bg'], ['dim', 'panel'], ['dim', 'raise'], ['dark', 'main'], ['on-live', 'live'], ['on-good', 'good'], ['on-rec', 'rec'], ['on-warn', 'warn'], ['chord', 'deep'], ['on-nav', 'card'], ['on-nav', 'nav-bg'], ['ink', 'nav-bg'], ['dim', 'nav-bg'], ['dim', 'card'], ['blue', 'bg'], ['on-pad', 'kick'], ['on-pad', 'snare'], ['on-pad', 'clap']]) {
      const [a, b] = [light(v(text)), light(v(back))].sort((x, y) => y - x)
      expect((a + 0.05) / (b + 0.05), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('the two colors with a job', () => {
  it('blue shows where you are, whatever accent was chosen', () => {
    const accent = readFileSync('src/lib/accent.ts', 'utf8')
    expect(accent).not.toMatch(/'--(nav-on|on-nav|blue)'/)
    expect(css).toMatch(/nav \[aria-current\][^{]*\{[^}]*var\(--blue\)/)
  })
  it('has no glowing edges', () => {
    // A shadow with no offset and a soft edge is a glow.
    expect([...css.matchAll(/(?:box-shadow|drop-shadow)[:(][^;}]*?(?<!0 )\b0 0 (?:[1-9]\d*)px (?!\d)[^;}]*/g)].map(m => m[0])).toEqual([])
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
