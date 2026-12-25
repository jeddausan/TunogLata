/** Dragging a pop-up down to close it: the sums, without the screen. Distances in pixels, speeds in pixels a second. */
export interface Point { t: number; y: number }

/** Where the pop-up is for a finger that moved `dy`: right under it going down, and held back more and more going up. */
export const follow = (dy: number, height: number) => (dy >= 0 ? dy : (dy * height * 0.3) / (height - 0.3 * dy))

/** How far something let go at this speed would still travel, as when scrolling. */
export const project = (v: number) => (v / 1000) * 0.998 / 0.002

/** Let go here at this speed: is it on its way out? `out` is how far down it is fully off the screen. */
export const closes = (y: number, v: number, out: number) => y + project(v) > out / 2

/** The finger's speed over the last tenth of a second; a pause before letting go counts as standing still. */
export function speed(points: Point[]) {
  const last = points[points.length - 1], first = points.find(p => last.t - p.t <= 100)
  return !first || first === last ? 0 : ((last.y - first.y) / (last.t - first.t)) * 1000
}

const W = (2 * Math.PI) / 0.3
/** A spring without bounce, `t` seconds after it was let go. It starts at the speed of the finger, so nothing jumps. */
export function settle(from: number, v: number, to: number, t: number) {
  const a = from - to, b = v + W * a, e = Math.exp(-W * t)
  return { y: to + (a + b * t) * e, v: (b - W * (a + b * t)) * e }
}
