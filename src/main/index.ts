import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'

// Hinweis: Keine direkten process.platform-Abfragen hier — die OS-Weiche kommt
// in Schritt 0.4 nach src/main/platform.ts (per Gate 0.4 erzwungen).
function createWindow(): void {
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

  // electron-vite: im Dev der Renderer-Dev-Server, im Build die gebaute Datei.
  const rendererUrl = process.env['ELECTRON_RENDERER_URL']
  if (rendererUrl) {
    void mainWindow.loadURL(rendererUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Zielplattformen sind Windows + Linux (kein macOS-Sonderfall) -> immer beenden.
app.on('window-all-closed', () => {
  app.quit()
})
