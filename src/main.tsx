import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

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
