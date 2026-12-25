/** Lists that change: what went fades, what came appears, and the rest slides to its new place. */
interface At { x: number; y: number }

/** What changed between two layouts. `moved` is how far to shift each item so that it starts where it was. */
export function plan<T>(before: Map<T, At>, after: Map<T, At>) {
  const moved: { node: T; x: number; y: number }[] = []
  for (const [node, is] of after) { const was = before.get(node); if (was && Math.hypot(was.x - is.x, was.y - is.y) >= 1) moved.push({ node, x: was.x - is.x, y: was.y - is.y }) }
  return { gone: [...before.keys()].filter(n => !after.has(n)), came: [...after.keys()].filter(n => !before.has(n)), moved }
}

/** Where the highlight starts when it leaves tab `a` for tab `b`: how far away, and how much wider. */
export const slideFrom = (a: At & { w: number }, b: At & { w: number }) => ({ x: a.x - b.x, y: a.y - b.y, k: a.w / b.w })

const EASE = 'cubic-bezier(.16, 1, .3, 1)'
interface Box extends At { w: number; h: number }

/** A phone's columns have no box of their own, so what they hold is measured from the page. */
const corner = (e: Element): DOMRect => (e.parentElement && getComputedStyle(e).display === 'contents' ? corner(e.parentElement) : e.getBoundingClientRect())

/** The lists around a button, and those of the page behind a pop-up. */
export function lists(near?: Element | null) {
  const all = new Set<Element>(document.querySelectorAll('main .page, main .col'))
  for (let e = near?.parentElement; e && e.tagName !== 'MAIN' && e.tagName !== 'DIALOG'; e = e.parentElement) all.add(e)
  return [...all]
}

/**
 * Call it right before a change: once the page shows the change, it is animated.
 * The change itself is never delayed; only a leftover of what went is drawn while it fades.
 */
export function glide(around: Element[]) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, live = around.filter(e => e.isConnected)
  // Measured from its own list, so scrolling and a pop-up that shrinks don't count as moving.
  const measure = (list: Element) => {
    const o = corner(list), m = new Map<HTMLElement, Box>()
    for (const e of list.children) { if (!(e instanceof HTMLElement) || e.tagName === 'DIALOG' || getComputedStyle(e).position === 'fixed') continue; const r = e.getBoundingClientRect(); m.set(e, { x: (r.left - o.left) / z, y: (r.top - o.top) / z, w: r.width / z, h: r.height / z }) }
    return m
  }
  const before = new Map(live.map(l => [l, measure(l)]))
  const seen = new MutationObserver(() => {
    const now = live.filter(l => l.isConnected).map(l => ({ list: l, was: before.get(l)!, ...plan<HTMLElement>(before.get(l)!, measure(l)) }))
    if (!now.some(n => n.gone.length || n.came.length)) return
    stop()
    for (const { list, was, gone, came, moved } of now) {
      for (const e of came) { for (const a of e.getAnimations()) a.cancel(); e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' }) }
      // Something that moves becomes the frame of the fixed buttons inside it, so those parts are left alone.
      for (const { node, x, y } of moved) if (!node.querySelector('.dock')) node.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 250, easing: EASE })
      for (const e of gone) if (!e.isConnected) fade(list, e, was.get(e)!, z)
    }
  })
  const timer = setTimeout(() => stop(), 1500), stop = () => { clearTimeout(timer); seen.disconnect() }
  for (const l of live) seen.observe(l, { childList: true })
}

function fade(list: Element, e: HTMLElement, at: Box, z: number) {
  e.querySelectorAll('audio, video').forEach(a => a.remove())
  e.inert = true; e.ariaHidden = 'true'
  Object.assign(e.style, { position: 'absolute', left: '0', top: '0', margin: '0', width: `${at.w}px`, height: `${at.h}px`, animation: 'none' })
  list.append(e)
  const o = corner(list), r = e.getBoundingClientRect()
  e.style.left = `${at.x - (r.left - o.left) / z}px`; e.style.top = `${at.y - (r.top - o.top) / z}px`
  const gone = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' })
  gone.onfinish = gone.oncancel = () => e.remove()
}
