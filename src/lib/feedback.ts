/** A howl stays near full level; played notes and speech rise and fall. Give it a level every 100 ms. */
export function feedbackGuard(loudest = -3, samples = 12) {
  let n = 0
  return (db: number) => (n = db > loudest ? n + 1 : 0) >= samples
}
