import { app, shell, BrowserWindow, session } from 'electron'
import { join } from 'path'
import { registerAgentIpc } from './ipc'
import { registerTerminalIpc } from './terminal'
import { initLogger, log } from './logger'

// Hinweis: Keine direkten OS-Abfragen hier — die OS-Weiche lebt allein in
// src/main/platform.ts (per Gate 0.4 erzwungen).

// Max-Abo erzwingen: ein gesetzter ANTHROPIC_API_KEY würde das Abo übersteuern und über die
// kostenpflichtige API abrechnen. Dieses Projekt nutzt ausschließlich das Max-Abo ->
// Key im App-Prozess entfernen (betrifft nur diesen Prozess, nicht die Shell des Users).
function enforceSubscriptionAuth(): void {
  if (process.env['ANTHROPIC_API_KEY']) {
    Reflect.deleteProperty(process.env, 'ANTHROPIC_API_KEY')
    console.warn('[auth] ANTHROPIC_API_KEY entfernt — Max-Abo wird erzwungen.')
  } else {
    console.log('[auth] Kein ANTHROPIC_API_KEY gesetzt — Max-Abo wird genutzt.')
  }
}

// Letzte Verteidigungslinie hinter contextIsolation: strikte Content-Security-Policy für den Renderer
// (der agenten-/vault-/tool-erzeugten Text + Markdown rendert). NUR im paketierten Build (file://) —
// im Dev würde eine CSP den Vite-HMR (eval/inline/ws) brechen, daher bleibt der Dev-Renderer unangetastet
// (Electrons Dev-Warnung ist erwartet). Beim Einführen des Packagings gegen die echte App verifizieren.
function applyContentSecurityPolicy(): void {
  if (!app.isPackaged) return
  const csp =
    "default-src 'self'; " +
    "script-src 'self'; " +
    "style-src 'self' 'unsafe-inline'; " + // React-Inline-Styles (z. B. XP-Balken-Breite)
    "img-src 'self' data:; " +
    "font-src 'self' data:; " +
    "connect-src 'self'; " + // Renderer macht keine Netz-Calls (alles über IPC im Main)
    "object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] } })
  })
}

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    title: 'Claude GUI Pixel',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Externe Links im Systembrowser öffnen, nicht im App-Fenster.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Defense-in-Depth: das Hauptfenster darf NIE vom Renderer weg-navigiert werden (z. B. durch
  // einen Link-Klick, der den In-App-Handler umgeht). Reine Reloads derselben URL bleiben erlaubt;
  // externe Links laufen über setWindowOpenHandler/shell.openExternal.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault()
  })

  // electron-vite: im Dev der Renderer-Dev-Server, im Build die gebaute Datei.
  const rendererUrl = process.env['ELECTRON_RENDERER_URL']
  if (rendererUrl) {
    void mainWindow.loadURL(rendererUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

void app.whenReady().then(() => {
  enforceSubscriptionAuth()
  applyContentSecurityPolicy()

  // 7.31a: Diagnose-Logging früh initialisieren + unbehandelte Fehler global einfangen (sonst gehen sie verloren).
  initLogger(app.getPath('logs'))
  log('info', 'app:start', { version: app.getVersion() })
  process.on('uncaughtException', (e) => log('error', 'uncaughtException', { err: e?.stack ?? String(e) }))
  process.on('unhandledRejection', (e) => log('error', 'unhandledRejection', { err: e instanceof Error ? e.stack : String(e) }))

  const mainWindow = createWindow()
  registerAgentIpc(mainWindow)
  registerTerminalIpc(mainWindow)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Zielplattformen sind Windows + Linux (kein macOS-Sonderfall) -> immer beenden.
app.on('window-all-closed', () => {
  app.quit()
})
