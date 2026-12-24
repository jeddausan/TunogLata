import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

// iPhones show the pressed look of buttons only when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true })

// Text fields are smaller than 16px, which makes iPhones zoom in on every tap. Pinch zoom still works there.
if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) document.querySelector('meta[name=viewport]')!.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1')

// Splash screen: stay long enough to be seen, and leave at once on a tap.
const splash = document.getElementById('splash')
if (splash) {
  const leave = () => { splash.classList.add('done'); setTimeout(() => splash.remove(), 320) }
  splash.addEventListener('pointerdown', leave, { once: true })
  setTimeout(leave, Math.max(0, 1300 - performance.now()))
}

// Offline use. Skipped inside previews that do not allow it.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !(window as any).claude) {
  // Show a new version straight away if it arrives just after opening. Later than that, wait for the
  // next opening, so an update never interrupts playing or recording.
  const hadVersion = !!navigator.serviceWorker.controller
  let touched = false
  addEventListener('pointerdown', () => { touched = true }, { once: true })
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadVersion && !touched && performance.now() < 20000) location.reload() })
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
