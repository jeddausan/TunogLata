/** Practice helpers for playing along with a song. */
export interface Mark { t: number; name: string }
export const SECTIONS = ['Intro', 'Verse', 'Chorus', 'Bridge', 'Solo', 'Outro']

/** Verse, then Verse 2, Verse 3. */
export function markName(name: string, marks: Mark[]): string {
  const used = new Set(marks.map(m => m.name))
  if (!used.has(name)) return name
  let n = 2
  while (used.has(`${name} ${n}`)) n++
  return `${name} ${n}`
}
/** A section lasts until the next one. The last stops just before the song ends, so it can still repeat. */
export const sectionEnd = (marks: Mark[], i: number, length: number) => marks[i + 1]?.t ?? Math.max(marks[i].t + 0.5, length - 0.4)

/** The next speed the player can do, never past the target. */
export function nextSpeed(speed: number, step: number, to: number, speeds: number[]): number {
  if (speed >= to) return speed
  const want = Math.min(to, speed + step)
  return speeds.find(s => s >= want && s > speed) ?? speed
}
