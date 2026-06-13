import React from 'react'
import ReactDOM from 'react-dom/client'
// Pixel-Fonts lokal gebündelt (offline, kein CDN) + zentrale Design-Tokens (Schritt 2.2).
import '@fontsource/press-start-2p'
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import './tokens.css'
import App from './App'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
