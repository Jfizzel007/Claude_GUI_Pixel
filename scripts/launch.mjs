import { spawn } from 'node:child_process'

// Warum dieser Wrapper?
// VSCode / Electron-basierte Terminals setzen ELECTRON_RUN_AS_NODE=1 (vom Extension-Host
// vererbt). Das zwingt das von electron-vite gestartete Electron in den reinen Node-Modus,
// wodurch require('electron') nur den Binary-Pfad statt der API zurückgibt -> electron.app
// ist undefined und die App crasht beim Start. Wir entfernen die Variable NUR für den
// Kindprozess, das aktuelle Terminal bleibt unangetastet.
//
// Bewusst ohne process.platform (Gate 0.4): shell:true lässt 'electron-vite' cross-platform
// über die node_modules/.bin-PATH-Auflösung laufen (Windows: .cmd via PATHEXT, Linux: sh).
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const mode = process.argv[2] === 'preview' ? 'preview' : 'dev'

// mode ist auf 'dev' | 'preview' beschränkt (kein User-Input) -> als ein Kommando-String
// übergeben; das vermeidet die DEP0190-Warnung (Args-Array + shell:true).
const child = spawn(`electron-vite ${mode}`, {
  stdio: 'inherit',
  env,
  shell: true
})

child.on('exit', (code) => process.exit(code ?? 0))
child.on('error', (err) => {
  console.error('[launch] Konnte electron-vite nicht starten:', err)
  process.exit(1)
})
