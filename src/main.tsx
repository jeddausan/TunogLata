import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

// iPhones show the pressed look of buttons only when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true })

// Text fields are smaller than 16px, which makes iPhones zoom in on every tap. Pinch zoom still works there.
if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) document.querySelector('meta[name=viewport]')!.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1')

// Splash screen. Its logo is a shared element: it flies up and becomes the logo in the header.
const splash = document.getElementById('splash')
if (splash) {
  const root = document.documentElement, EASE = 'cubic-bezier(.16, 1, .3, 1)', calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let left = false
  const leave = () => {
    if (left) return
    left = true
    const part = (c: string) => splash.querySelector<HTMLElement>(c)!, logo = document.querySelector('.top .logo'), title = document.querySelector<HTMLElement>('.top .brand')
    const fade = (el: Element, ms: number) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' })
    // The screen behind starts arriving while the logo is on its way.
    splash.style.pointerEvents = 'none'
    root.classList.replace('booting', 'landing')
    fade(part('.ground'), 300); fade(part('.line'), 200); fade(part('.by'), 200)
    const end = () => { root.classList.remove('landing'); splash.remove() }
    if (calm || !logo || !title) { fade(splash, 300).finished.then(end, end); return }
    const mark = part('.mark'), word = part('.word')
    const fly = (el: HTMLElement, x: number, y: number, k: number) => { const r = el.getBoundingClientRect(); return el.animate([{ transform: 'none' }, { transform: `translate(${x - r.left}px, ${y - r.top}px) scale(${k})` }], { duration: 300, easing: EASE, fill: 'forwards' }) }
    const to = logo.getBoundingClientRect()
    fly(mark, to.left, to.top, to.width / mark.offsetWidth)
    // Reopened on another screen: a phone's header shows that screen's name, so the drawn name just fades.
    if (!title.getClientRects().length) { fade(word, 200).finished.then(end, end); return }
    // Line the drawn name up with the header's lettering: same width, same baseline.
    const text = document.createRange()
    text.selectNodeContents(title)
    const t = text.getBoundingClientRect(), size = parseFloat(getComputedStyle(title).fontSize), k = t.width / word.offsetWidth
    const letter = word.querySelector<HTMLElement>('.letter')!, base = (letter.offsetTop + letter.offsetHeight) * k
    fly(word, t.left, t.top + t.height / 2 + size * 0.36 - base, k).finished.then(end, end)
  }
  splash.addEventListener('pointerdown', leave)
  // About a second from the moment the animation could start, however long the pictures took.
  const wait = () => { const t = Number(splash.dataset.t); if (t) setTimeout(leave, Math.max(0, t + 1250 - performance.now())); else setTimeout(wait, 50) }
  wait()
}

// Offline use. Skipped inside previews that do not allow it.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !(window as any).claude) {
  // Show a new version straight away if it arrives just after opening. Later than that, wait for the
  // next opening, so an update never interrupts playing or recording.
  const hadVersion = !!navigator.serviceWorker.controller
  let touched = false
  addEventListener('pointerdown', () => { touched = true }, { once: true })
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadVersion && !touched && performance.now() < 20000) { // Skip the splash after the reload only if it has already played to the end.
    if (!document.getElementById('splash')) try { sessionStorage.setItem('quiet', '1') } catch { /* the splash plays again */ } location.reload() } })
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
