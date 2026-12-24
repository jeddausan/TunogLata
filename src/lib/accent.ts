/** The accent color for a hue, kept light enough to read with dark text on it and on the dark page. */
export const ORANGE_HUE = 13

const hex = (h: number, l: number) => {
  const a = Math.min(l, 1 - l)
  const part = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${part(0)}${part(8)}${part(4)}`
}
const light = (c: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (x: string, y: string) => { const [a, b] = [light(x), light(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05) }

export function accent(hue: number) {
  let l = 0.57
  while (contrast(hex(hue, l), '#121218') < 4.5) l += 0.01
  return { main: hex(hue, l), soft: hex(hue, Math.max(0.75, l + 0.08)) }
}

/** null puts back the app's own orange. */
export function applyAccent(hue: number | null, style: CSSStyleDeclaration = document.documentElement.style) {
  const c = hue === null ? null : accent(hue)
  const vars = { '--main': c?.main, '--ring': c?.main, '--sel': c?.main, '--nav-on': c && `${c.main}29`, '--tint': c && `${c.main}59`, '--on-nav': c?.soft, '--chord': c?.soft }
  for (const [k, v] of Object.entries(vars)) if (v) style.setProperty(k, v); else style.removeProperty(k)
}
