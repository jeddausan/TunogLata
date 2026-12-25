import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/style.css', 'utf8')

describe('spacing rules', () => {
  it('uses only 4, 8, 16, 24 and 48 for padding, margins and gaps', () => {
    const bad: string[] = []
    for (const m of css.matchAll(/(?:^|[;{]\s*)((?:padding|margin|gap|row-gap|column-gap)[a-z-]*)\s*:\s*([^;}]+)/gm)) {
      // Totals built from the nav and dock heights are sums of scale values, so skip calc().
      const value = m[2].replace(/calc\((?:[^()]|\([^()]*\))*\)/g, '')
      for (const px of value.matchAll(/-?[\d.]+px/g)) if (!['0px', '4px', '8px', '16px', '24px', '48px'].includes(px[0].replace('-', ''))) bad.push(`${m[1]}: ${m[2].trim()}`)
    }
    expect(bad).toEqual([])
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
    for (const [text, back] of [['ink', 'bg'], ['ink', 'panel'], ['dim', 'bg'], ['dim', 'panel'], ['dim', 'raise'], ['dark', 'main'], ['on-live', 'live'], ['on-good', 'good'], ['on-rec', 'rec'], ['on-warn', 'warn'], ['chord', 'deep'], ['ink', 'chosen'], ['ink', 'raise'], ['main', 'card'], ['main', 'raise'], ['warn', 'raise'], ['good', 'card'], ['ink', 'nav-bg'], ['dim', 'nav-bg'], ['dim', 'card'], ['on-tone', 'tone']]) {
      const [a, b] = [light(v(text)), light(v(back))].sort((x, y) => y - x)
      expect((a + 0.05) / (b + 0.05), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})

const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}')), rest = css.slice(css.indexOf('\n}'))
const page = readFileSync('index.html', 'utf8')

describe('type', () => {
  it('has one scale', () => {
    expect([...root.matchAll(/--f\d: (\d+)px/g)].map(m => Number(m[1]))).toEqual([12, 14, 16, 20, 28, 48, 72, 112])
    const sizes = [...rest.matchAll(/font-size:\s*([^;}]+)/g)].map(m => m[1].replace(' !important', '').trim())
    expect(sizes.length).toBeGreaterThan(20)
    expect(sizes.filter(v => v !== 'inherit' && !/^var\(--f[1-8]\)$/.test(v))).toEqual([])
    for (const m of page.matchAll(/font: [\d]+ (\d+)px/g)) expect([12, 14, 16, 20, 28, 48]).toContain(Number(m[1]))
  })
  it('spaces the letters to suit the size: small text a little open, large text tighter', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8].map(n => Number(css.match(new RegExp(`--s${n}: (-?[\\d.]+)(?:em|;)`))?.[1]))
    expect(s[0]).toBeGreaterThan(0); expect(s[1]).toBe(0)
    s.slice(1).forEach((x, i) => expect(x).toBeLessThanOrEqual(s[i]))
    // Tab lines up in columns, and the band's code is spread out to be read aloud.
    const wrong = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => !/\.tab\b|\.bandcode/.test(m[1])).flatMap(m => [...m[2].matchAll(/font-size: var\(--f(\d)\)/g)].filter(f => !m[2].includes(`letter-spacing: var(--s${f[1]})`)).map(() => m[1].trim()))
    expect(wrong).toEqual([])
  })
  it('has three weights', () => {
    const weights = [...(css + page).matchAll(/font-weight:\s*(\w+)|font: (\d+) /g)].map(m => m[1] ?? m[2])
    expect(weights.length).toBeGreaterThan(20)
    expect([...new Set(weights)].sort()).toEqual(['500', '600', '700'])
  })
  it('leaves no size or weight to the browser', () => {
    // Browsers draw bold inside bold at 900, and small text at 83% of what is around it.
    expect(rest).toMatch(/\nb, strong \{ font-weight: 700; \}/); expect(rest).toMatch(/\nsmall \{ font-size: var\(--f1\);/)
  })
})

describe('one accent', () => {
  it('names no second accent', () => {
    expect(css).not.toMatch(/--(blue|nav-on|on-nav|sel|kick|snare|hat|open|clap|low)\b/)
    expect(readFileSync('src/lib/multi.ts', 'utf8')).not.toMatch(/color:/)
  })
  it('gives each part of the Sequencer its own color, easy to tell apart and to read', () => {
    const parts = ['kick', 'snare', 'hat', 'open', 'clap', 'bass'], hex = parts.map(n => css.match(new RegExp(`--p-${n}: (#[0-9a-f]{6})`))?.[1] ?? '')
    const rgb = hex.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))
    rgb.forEach((a, i) => rgb.slice(i + 1).forEach((b, k) => expect(Math.hypot(...a.map((x, j) => x - b[j])), `${parts[i]} and ${parts[i + 1 + k]}`).toBeGreaterThan(60)))
    rgb.forEach((a, i) => expect(0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2], parts[i]).toBeGreaterThan(130))
    for (const n of parts) expect(css).toContain(`.${n} { --part-on: var(--p-${n}); }`)
  })
  it('lets the background through the cards a little, and text stays readable over it', () => {
    const see = Number(css.match(/--glass: color-mix\(in srgb, var\(--card\) (\d+)%, transparent\)/)?.[1]) / 100, line = Number(css.match(/--string: color-mix\(in srgb, var\(--wire\) (\d+)%, transparent\)/)?.[1]) / 100
    expect(see).toBeGreaterThanOrEqual(0.5); expect(see).toBeLessThanOrEqual(0.6); expect(line).toBeGreaterThanOrEqual(0.4)
    const hex = (n: string) => { const h = css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))![1]; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) }
    const over = (a: number[], b: number[], k: number) => a.map((x, i) => x * k + b[i] * (1 - k))
    const light = (c: number[]) => { const [r, g, b] = c.map(x => x / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    // The worst place: small gray text on a card, with a string behind it at the brightest part of the page.
    const card = over(hex('card'), over(hex('wire'), hex('page-top'), line), see)
    expect((light(hex('dim')) + 0.05) / (light(card) + 0.05)).toBeGreaterThanOrEqual(4.5)
    // Text straight on the page has no card to soften the string behind it, so it is lighter.
    const page = over(hex('wire'), hex('page-top'), line)
    expect((light(hex('loose')) + 0.05) / (light(page) + 0.05)).toBeGreaterThanOrEqual(4.5)
    for (const c of ['block', 'card', 'track-card', 'settings', 'toollist button']) expect(rest).toMatch(new RegExp(`:is\\([^)]*\\.${c}\\b[^)]*\\) \\{ background: var\\(--glass\\)`))
  })
  it('has frosted bars that stay readable over the brightest thing that scrolls under them', () => {
    const hex = (n: string) => { const h = css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))![1]; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) }
    const light = (c: number[]) => { const [r, g, b] = c.map(x => x / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const k = Number(css.match(/--bar: color-mix\(in srgb, var\(--bg\) (\d+)%, transparent\)/)?.[1]) / 100
    const under = hex('bg').map((x, i) => x * k + hex('knob')[i] * (1 - k))
    expect((light(hex('loose')) + 0.05) / (light(under) + 0.05)).toBeGreaterThanOrEqual(4.5)
    for (const bar of ['\\.top', 'nav', '\\.dock::before']) expect(rest).toMatch(new RegExp(`(^|[\\s,(])${bar}[^{}]*\\{[^{}]*backdrop-filter: blur\\(8px\\)`))
    // The build adds the older iPhone form itself. Written by hand as well, it drops the standard one and the blur is gone.
    expect(css).not.toContain('-webkit-backdrop-filter')
  })
  it('turns solid when the device asks for less transparency or more contrast', () => {
    const m = css.match(/@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{([\s\S]*?)\n\}/)
    for (const t of ['--glass: var(--card)', '--bar: var(--bg)', '.top, nav, .dock::before, dialog::backdrop { backdrop-filter: none; }']) expect(m?.[1]).toContain(t)
  })
  it('shows where you are without it', () => {
    for (const m of rest.matchAll(/nav[^{}]*\[aria-current\][^{]*\{([^}]*)\}/g)) expect(m[1]).not.toContain('--main')
    expect(rest).toMatch(/nav \[aria-current\]/)
  })
  it('takes every color from a token', () => { expect([...rest.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(m => m[0]).filter(c => c !== '#splash')).toEqual([]) })
})

describe('corners and shadows', () => {
  it('has one radius family', () => {
    expect(root).toContain('--r: 8px; --r-s: 4px; --r-full: 999px')
    const parts = [...rest.matchAll(/border-radius:\s*([^;}]+)/g)].flatMap(m => m[1].replace(' !important', '').trim().split(' '))
    expect(parts.filter(v => !['0', 'var(--r)', 'var(--r-s)', 'var(--r-full)'].includes(v))).toEqual([])
  })
  it('has soft, tight shadows', () => {
    const drawn = [...css.matchAll(/(?:--lift|box-shadow): (?:[^;}]*, )?(?:-?\d+px|0) (?:-?\d+px|0) (\d+)px (?:var\(--shade\))/g)].map(m => Number(m[1]))
    expect(drawn.length).toBeGreaterThan(0)
    for (const blur of drawn) expect(blur).toBeLessThanOrEqual(16)
    expect(parseInt(css.match(/--shade: #000000([0-9a-f]{2})/)![1], 16) / 255).toBeLessThanOrEqual(0.3)
    for (const m of css.matchAll(/[^-]blur\((\d+)px\)/g)) expect(Number(m[1])).toBeLessThanOrEqual(8)
  })
  it('has no glowing edges', () => {
    // A shadow with no offset and a soft edge is a glow.
    expect([...css.matchAll(/(?:box-shadow|drop-shadow)[:(][^;}]*?(?<!0 )\b0 0 (?:[1-9]\d*)px (?!\d)[^;}]*/g)].map(m => m[0])).toEqual([])
  })
})

describe('motion rules', () => {
  const all = css + readFileSync('index.html', 'utf8')
  // The background's strings are the one thing that keeps moving, so they have their own rule below.
  const every = [...all.matchAll(/(?:transition|animation)(?:-duration)?:\s*([^;}]+)/g)].map(m => m[1]), sway = every.filter(r => /\bsway\b/.test(r)), rules = every.filter(r => !/\bsway\b/.test(r))
  it('never moves at a constant speed', () => {
    expect(rules.length).toBeGreaterThan(8)
    expect(rules.filter(r => /\blinear\b/.test(r))).toEqual([])
    for (const r of rules) if (/\d/.test(r) && !/^[\d.s, ]+$/.test(r)) expect(r).toMatch(/ease-out|--out-ease|--spring|cubic-bezier/)
  })
  it('takes 200 to 300 ms', () => {
    for (const r of rules) for (const t of r.replace(/cubic-bezier\([^)]*\)/g, '').matchAll(/(\d*\.?\d+)s\b/g)) if (Number(t[1])) { expect(Number(t[1]), r).toBeGreaterThanOrEqual(0.2); expect(Number(t[1]), r).toBeLessThanOrEqual(0.3) }
  })
  it('moves the background slowly, and only where the graphics chip does the work', () => {
    expect(sway.length).toBeGreaterThan(0)
    for (const r of sway) { expect(r).toMatch(/ease-in-out infinite alternate/); for (const t of r.matchAll(/(\d+)s\b/g)) expect(Number(t[1])).toBeGreaterThanOrEqual(10) }
    const frames = css.match(/@keyframes sway \{(.*)\}/)![1]
    expect([...frames.matchAll(/([a-z-]+):/g)].map(m => m[1]).filter(x => x !== 'transform')).toEqual([])
  })
  it('stops the background when the device asks for less motion', () => { expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \*, [^}]*animation: none !important/) })
  it('presses buttons to 0.96', () => { expect(css).toMatch(/button:active[^{]*\{ transform: scale\(\.96\)/) })
})
