import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

// Offline use. Skipped inside previews that do not allow it.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !(window as any).claude) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
