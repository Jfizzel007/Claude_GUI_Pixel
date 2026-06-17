import React from 'react'
import ReactDOM from 'react-dom/client'
// Pixel-Fonts lokal gebündelt (offline, kein CDN) + zentrale Design-Tokens (Schritt 2.2).
import '@fontsource/press-start-2p'
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import './tokens.css'
import App from './App'

// 7.31a: unbehandelte Renderer-Fehler ins zentrale Diagnose-Log (sonst nur in der DevTools-Konsole, die im
// paketierten Betrieb niemand sieht). Best-effort — fängt nie selbst eine Exception.
window.addEventListener('error', (e) => {
  window.api?.log?.write('error', 'window.onerror', { message: e.message, source: e.filename, line: e.lineno })
})
window.addEventListener('unhandledrejection', (e) => {
  const r: unknown = e.reason
  window.api?.log?.write('error', 'unhandledrejection', { reason: r instanceof Error ? r.message : String(r) })
})

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
