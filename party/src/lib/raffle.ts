import type { Rand } from './random'

export function names(text: string): string[] {
  const seen = new Map<string, string>()
  for (const line of text.split('\n')) {
    const name = line.trim()
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
  }
  return [...seen.values()]
}

/** Names not drawn yet, whatever their capitals. */
export function remaining(all: readonly string[], drawn: readonly string[]): string[] {
  const gone = new Set(drawn.map(n => n.toLowerCase()))
  return all.filter(n => !gone.has(n.toLowerCase()))
}

export function pick(all: readonly string[], drawn: readonly string[], rand: Rand = Math.random): string | null {
  const left = remaining(all, drawn)
  return left.length ? left[Math.floor(rand() * left.length)] : null
}
