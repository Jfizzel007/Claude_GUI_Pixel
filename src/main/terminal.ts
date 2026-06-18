import { spawn } from 'node-pty'
import type { IPty } from 'node-pty'
import { ipcMain } from 'electron'
import type { BrowserWindow } from 'electron'
import { IPC } from '../shared/agent'
import { getShell } from './platform'
import { getCurrentCwd } from './ipc'

// 1.5: genau EIN eingebettetes Terminal — ein echtes Shell-Panel über node-pty (Windows: ConPTY).
// Läuft unabhängig vom Claude-Agent-Stream (eigener Prozess) -> beide stören sich nicht (Gate-Probe).
let term: IPty | null = null

function disposeTerminal(): void {
  if (!term) return
  try {
    term.kill()
  } catch {
    // Prozess bereits beendet — ignorieren.
  }
  term = null
}

/** Registriert die IPC-Handler für das eingebettete Terminal (Start, Input, Resize, Kill). */
export function registerTerminalIpc(window: BrowserWindow): void {
  // Startet (oder ersetzt) das Terminal mit der Shell aus platform.ts im aktuellen Arbeitsordner.
  ipcMain.handle(IPC.terminalStart, (_event, cols: unknown, rows: unknown): void => {
    const safeCols = typeof cols === 'number' && cols > 0 ? Math.floor(cols) : 80
    const safeRows = typeof rows === 'number' && rows > 0 ? Math.floor(rows) : 24
    disposeTerminal() // ein evtl. laufendes Terminal sauber beenden, bevor ein neues startet
    const proc = spawn(getShell(), [], {
      name: 'xterm-color',
      cols: safeCols,
      rows: safeRows,
      cwd: getCurrentCwd(),
      env: process.env as { [key: string]: string }
    })
    term = proc
    // Nur das AKTUELLE pty darf senden/nullen -> schützt gegen Nachzügler-Events eines bereits
    // ersetzten pty (z. B. beim React-StrictMode-Doppel-Mount im Dev).
    proc.onData((data) => {
      if (term === proc && !window.isDestroyed()) window.webContents.send(IPC.terminalData, data)
    })
    proc.onExit(() => {
      if (term === proc) term = null
    })
  })

  ipcMain.on(IPC.terminalInput, (_event, data: unknown): void => {
    if (typeof data === 'string') term?.write(data)
  })

  ipcMain.on(IPC.terminalResize, (_event, cols: unknown, rows: unknown): void => {
    if (typeof cols === 'number' && typeof rows === 'number' && cols > 0 && rows > 0) {
      try {
        term?.resize(Math.floor(cols), Math.floor(rows))
      } catch {
        // Resize kann mit einem gerade beendeten pty kollidieren — ungefährlich.
      }
    }
  })

  // kill als invoke (handle), NICHT send: so liegen start UND kill auf DEMSELBEN IPC-Kanal und
  // werden garantiert in Absendereihenfolge (FIFO) verarbeitet. Sonst könnte ein kill aus einem
  // Cleanup ein frisch gestartetes pty treffen (StrictMode: start#1/kill#1/start#2 -> term=null).
  ipcMain.handle(IPC.terminalKill, (): void => {
    disposeTerminal()
  })
}
