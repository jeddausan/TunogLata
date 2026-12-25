import type { Rand } from './random'

export function names(text: string): string[] {
  const seen = new Map<string, string>()
  for (const line of text.split('\n')) {
    const name = line.trim()
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
  }
  return [...seen.values()]
}

export function pick(all: readonly string[], drawn: readonly string[], rand: Rand = Math.random): string | null {
  const left = all.filter(n => !drawn.includes(n))
  return left.length ? left[Math.floor(rand() * left.length)] : null
}
