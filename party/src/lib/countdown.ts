export function countdown(now: Date) {
  const newYear = now.getMonth() === 0 && now.getDate() === 1
  const year = newYear ? now.getFullYear() : now.getFullYear() + 1
  const left = newYear ? 0 : Math.ceil((new Date(year, 0, 1).getTime() - now.getTime()) / 1000)
  return {
    newYear, year,
    days: Math.floor(left / 86400),
    hours: Math.floor(left / 3600) % 24,
    minutes: Math.floor(left / 60) % 60,
    seconds: left % 60,
  }
}

/** Whole seconds until an end time. Read from the clock, so a sleeping phone stays right. */
export const secondsLeft = (end: number, now: number, most = Infinity) => Math.min(most, Math.max(0, Math.ceil((end - now) / 1000)))
